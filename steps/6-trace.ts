// Step 6 — Look at a run after it happened.
// The trace stays on disk: you can inspect a run that failed yesterday without running it again.
// `npm run trace` shows the latest one. Open the .jsonl to see the input and output of every span.

import { loadLatestTrace, printTimeline } from "../lib/trace.ts";

const { file, spans } = await loadLatestTrace();
console.log(`📄 ${file}\n`);
printTimeline(spans);

const slowest = [...spans].sort((a, b) => b.ms - a.ms)[0];
console.log(`\nslowest span: step ${slowest.step} · ${slowest.name} · ${slowest.ms} ms`);
const errors = spans.filter((s) => s.output?.startsWith("Error") || s.output?.startsWith("Refused"));
console.log(errors.length ? `⚠️  ${errors.length} tool error(s): ${errors.map((e) => e.name).join(", ")}` : "no tool errors");
