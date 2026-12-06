// Observability in ~60 lines: every model call and every tool call is a span.
// A span = what ran, when it started, how long it took, and what went in and out.
// Spans are saved as JSONL (one JSON per line), the same idea as OpenTelemetry traces.

import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export type Span = {
  step: number;
  kind: "model" | "tool";
  name: string;
  start: number; // ms since the run started
  ms: number;
  promptTokens?: number;
  completionTokens?: number;
  input?: string;
  output?: string;
};

const TRACES_DIR = "traces";

export class Tracer {
  readonly spans: Span[] = [];
  private readonly t0 = performance.now();

  // Runs fn and records how long it took. `describe` adds what we want to keep from the result.
  async span<T>(
    base: Omit<Span, "start" | "ms">,
    fn: () => Promise<T>,
    describe?: (result: T) => Partial<Span>,
  ): Promise<T> {
    const start = performance.now();
    const result = await fn();
    this.spans.push({
      ...base,
      start: Math.round(start - this.t0),
      ms: Math.round(performance.now() - start),
      ...describe?.(result),
    });
    return result;
  }

  async save(): Promise<string> {
    await mkdir(TRACES_DIR, { recursive: true });
    const file = join(TRACES_DIR, `run-${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`);
    await writeFile(file, this.spans.map((s) => JSON.stringify(s)).join("\n") + "\n", "utf-8");
    return file;
  }
}

export async function loadLatestTrace(): Promise<{ file: string; spans: Span[] }> {
  const files = (await readdir(TRACES_DIR).catch(() => [])).filter((f) => f.endsWith(".jsonl")).sort();
  if (!files.length) throw new Error("No traces yet. Run `npm run fixer` first.");
  const file = join(TRACES_DIR, files.at(-1)!);
  const spans = (await readFile(file, "utf-8")).trim().split("\n").map((line) => JSON.parse(line) as Span);
  return { file, spans };
}

// A waterfall in the terminal: where each span starts and how long it lasts.
export function printTimeline(spans: Span[]) {
  const WIDTH = 32;
  const total = Math.max(...spans.map((s) => s.start + s.ms), 1);
  const seconds = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`);

  console.log(`── Timeline ${"─".repeat(36)} ${seconds(total)}`);
  for (const s of spans) {
    const offset = Math.floor((s.start / total) * WIDTH);
    const width = Math.max(1, Math.round((s.ms / total) * WIDTH));
    const bar = " ".repeat(offset) + (s.kind === "model" ? "█" : "▒").repeat(width);
    const label = (s.kind === "model" ? "model" : s.name).padEnd(11);
    const tokens = s.promptTokens ? `  ${s.promptTokens} tok` : "";
    console.log(`${String(s.step).padStart(2)} ${label} ${bar.padEnd(WIDTH)} ${seconds(s.ms).padStart(7)}${tokens}`);
  }

  const modelMs = spans.filter((s) => s.kind === "model").reduce((sum, s) => sum + s.ms, 0);
  const toolMs = spans.filter((s) => s.kind === "tool").reduce((sum, s) => sum + s.ms, 0);
  const pct = (ms: number) => Math.round((ms / (modelMs + toolMs || 1)) * 100);
  console.log(`time in model ${pct(modelMs)}% · in tools ${pct(toolMs)}%`);
}
