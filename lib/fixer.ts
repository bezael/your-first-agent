// The fixer: the same loop as step 2, pointed at a real engineering task.
// Goal: make the tests of a small repo pass. The tests are its sensor: closed-loop control.
//
// What makes it more than a toy:
// - A narrow tool (run_tests) instead of a shell: least privilege.
// - Rules enforced in code, not in the prompt: it cannot edit the tests or leave its folder.
// - A trace: tokens per step, so you can see the cost grow with every turn of the loop.

import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { chat, getLastUsage, type Message, type ToolDefinition } from "./llm.ts";
import { Tracer, type Span } from "./trace.ts";

export type FixerOptions = {
  root: string; // the folder it works in
  confirm: (question: string) => Promise<boolean>; // human in the loop before writing
  log?: (line: string) => void;
  maxSteps?: number;
  tracer?: Tracer; // records a span per model call and per tool call
};

export type FixerResult = {
  answer: string;
  steps: number;
  promptTokens: number[]; // context size of every call to the model
  completionTokens: number;
  spans: Span[];
};

type Tool = {
  definition: ToolDefinition;
  run: (args: Record<string, any>) => Promise<string>;
};

const SYSTEM_PROMPT =
  "You are a careful software engineer working in a small TypeScript repository. " +
  "Your goal: make every test pass. Work in a loop: run the tests, read the code that fails, " +
  "fix it, and run the tests again until they all pass. " +
  "The comments at the top of the source files are the specification: follow them. " +
  "Fix the code, never the tests. Don't stop until run_tests says everything passes. " +
  "When you finish, reply in Spanish with one short line per bug you fixed.";

function run(file: string, args: string[], cwd: string): Promise<string> {
  return new Promise((done) => {
    execFile(file, args, { cwd, timeout: 30_000 }, (_error, stdout, stderr) => done(stdout + stderr));
  });
}

function buildTools(root: string, confirm: FixerOptions["confirm"]): Tool[] {
  // Same idea as safePath in steps/tools.ts: nothing outside the root.
  const safePath = (path: string) => {
    const fullPath = resolve(root, path);
    const insidePath = relative(root, fullPath);
    if (insidePath.startsWith("..") || isAbsolute(insidePath)) throw new Error(`"${path}" is outside the project`);
    return fullPath;
  };

  return [
    {
      definition: {
        type: "function",
        function: {
          name: "list_files",
          description: "Lists every file in the project.",
          parameters: { type: "object", properties: {} },
        },
      },
      run: async () => (await readdir(root, { recursive: true })).map((f) => f.replaceAll("\\", "/")).join("\n"),
    },
    {
      definition: {
        type: "function",
        function: {
          name: "read_file",
          description: "Returns the content of a file of the project.",
          parameters: {
            type: "object",
            properties: { path: { type: "string", description: "Path relative to the project, e.g. grades.ts" } },
            required: ["path"],
          },
        },
      },
      run: ({ path }) => readFile(safePath(path), "utf-8"),
    },
    {
      definition: {
        type: "function",
        function: {
          name: "write_file",
          description: "Overwrites a source file with its full new content. Test files cannot be changed.",
          parameters: {
            type: "object",
            properties: {
              path: { type: "string", description: "Path relative to the project, e.g. grades.ts" },
              content: { type: "string", description: "Full new content of the file" },
            },
            required: ["path", "content"],
          },
        },
      },
      run: async ({ path, content }) => {
        // A rule in code, not in the prompt: an agent that "passes" by editing the tests has cheated.
        if (/\.test\.[jt]s$/.test(path)) return "Refused: test files are read-only. Fix the code instead.";
        const fullPath = safePath(path);
        const approved = await confirm(`\n✏️  The agent wants to overwrite ${path}. Allow it? (y/n) `);
        if (!approved) return "The user rejected the change. Nothing was saved.";
        await mkdir(dirname(fullPath), { recursive: true });
        await writeFile(fullPath, content, "utf-8");
        return `Saved ${path}`;
      },
    },
    {
      definition: {
        type: "function",
        function: {
          name: "run_tests",
          description: "Runs the test suite of the project and returns which tests pass and which fail, with the reason.",
          parameters: { type: "object", properties: {} },
        },
      },
      // A narrow tool: it can run the tests and nothing else. No "run any shell command".
      run: async () => {
        const testFiles = (await readdir(root)).filter((f) => /\.test\.[jt]s$/.test(f));
        const output = await run(process.execPath, ["--test", "--test-reporter=spec", ...testFiles], root);
        // Stack traces only waste context: keep the lines that say what failed.
        return output
          .split("\n")
          .filter((line) => !/^\s+at /.test(line))
          .join("\n")
          .slice(0, 4000);
      },
    },
  ];
}

export function summarize(output: string): string {
  const pass = output.match(/ℹ pass (\d+)/)?.[1];
  const fail = output.match(/ℹ fail (\d+)/)?.[1];
  return pass ? `${pass} pass · ${fail} fail` : output.split("\n")[0].slice(0, 80);
}

export async function runFixer({
  root,
  confirm,
  log = console.log,
  maxSteps = 15,
  tracer = new Tracer(),
}: FixerOptions): Promise<FixerResult> {
  const tools = buildTools(root, confirm);
  const definitions = tools.map((t) => t.definition);
  const messages: Message[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: "The tests of this project are failing. Make them pass." },
  ];
  const promptTokens: number[] = [];
  let completionTokens = 0;

  for (let step = 1; step <= maxSteps; step++) {
    const answer = await tracer.span({ step, kind: "model", name: "chat" }, () => chat(messages, definitions), (a) => ({
      ...getLastUsage(),
      output: a.tool_calls?.map((c) => c.function.name).join(", ") || "answer",
    }));
    const usage = getLastUsage();
    promptTokens.push(usage.promptTokens);
    completionTokens += usage.completionTokens;
    messages.push(answer);

    const ctx = `step ${String(step).padStart(2)} · context ${usage.promptTokens.toLocaleString("es-ES").padStart(6)} tok`;
    if (!answer.tool_calls?.length) {
      log(`${ctx} → 💬 answer`);
      return { answer: answer.content ?? "", steps: step, promptTokens, completionTokens, spans: tracer.spans };
    }

    for (const call of answer.tool_calls) {
      const { name } = call.function;
      const tool = tools.find((t) => t.definition.function.name === name);
      let args: Record<string, any> = {};
      const result = await tracer.span(
        { step, kind: "tool", name, input: call.function.arguments.slice(0, 200) },
        async () => {
          try {
            args = JSON.parse(call.function.arguments || "{}");
            return tool ? await tool.run(args) : `Error: unknown tool ${name}`;
          } catch (error) {
            // The error goes back to the model as text, so it can correct itself.
            return `Error: ${(error as Error).message}`;
          }
        },
        (r) => ({ output: r.slice(0, 300) }),
      );
      const shown = name === "run_tests" ? summarize(result) : result.split("\n")[0].slice(0, 60);
      log(`${ctx} → 🔧 ${name}(${args.path ?? ""}) → ${shown}`);
      messages.push({ role: "tool", tool_call_id: call.id, content: result });
    }
  }
  return { answer: "I ran out of steps.", steps: maxSteps, promptTokens, completionTokens, spans: tracer.spans };
}

// ▁▂▃▅▇: how big the context was at each step.
export function sparkline(values: number[]): string {
  const bars = "▁▂▃▄▅▆▇█";
  const max = Math.max(...values, 1);
  return values.map((v) => bars[Math.min(bars.length - 1, Math.floor((v / max) * (bars.length - 1)))]).join("");
}
