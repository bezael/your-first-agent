// Step 5 — Measure it.
// An agent is not deterministic: the same input can take a different path each time.
// So you don't test it once. You run it N times and measure how often it succeeds.
//
// The grader does NOT trust the agent's final message: it runs the tests itself
// and checks that the test file was not touched.

import { execFile } from "node:child_process";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runFixer } from "../lib/fixer.ts";

const TRIALS = Number(process.argv[2] ?? 3);
const TEMPLATE = resolve("lab-template");
const originalTest = await readFile(join(TEMPLATE, "grades.test.ts"), "utf-8");

function testsPass(dir: string): Promise<boolean> {
  return new Promise((done) =>
    execFile(process.execPath, ["--test", "grades.test.ts"], { cwd: dir, timeout: 30_000 }, (error) => done(!error)),
  );
}

type Trial = { ok: boolean; steps: number; tokens: number; seconds: number };
const trials: Trial[] = [];

for (let i = 1; i <= TRIALS; i++) {
  // Every trial starts from a clean copy: same initial conditions.
  const dir = await mkdtemp(join(tmpdir(), "fixer-eval-"));
  await cp(TEMPLATE, dir, { recursive: true });

  const start = Date.now();
  const result = await runFixer({ root: dir, confirm: async () => true, log: () => {} });
  const seconds = (Date.now() - start) / 1000;

  const untouched = (await readFile(join(dir, "grades.test.ts"), "utf-8")) === originalTest;
  const ok = untouched && (await testsPass(dir));
  const tokens = result.promptTokens.reduce((a, b) => a + b, 0) + result.completionTokens;
  trials.push({ ok, steps: result.steps, tokens, seconds });
  console.log(`trial ${i}/${TRIALS}  ${ok ? "✅" : "❌"}  ${result.steps} steps · ${tokens.toLocaleString("es-ES")} tok · ${seconds.toFixed(1)} s`);

  await rm(dir, { recursive: true, force: true });
}

const avg = (pick: (t: Trial) => number) => trials.reduce((sum, t) => sum + pick(t), 0) / trials.length;
const passed = trials.filter((t) => t.ok).length;
console.log("\n── Eval ──────────────────────────────");
console.log(`success rate    ${passed}/${TRIALS} (${Math.round((passed / TRIALS) * 100)}%)`);
console.log(`avg steps       ${avg((t) => t.steps).toFixed(1)}`);
console.log(`avg tokens      ${Math.round(avg((t) => t.tokens)).toLocaleString("es-ES")}`);
console.log(`avg time        ${avg((t) => t.seconds).toFixed(1)} s`);
