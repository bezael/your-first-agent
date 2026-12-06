// Step 4 — From toy to system.
// The same loop, now with a goal you can check: "make the tests pass".
// Run `npm run lab:reset` to get the buggy code back, and `npm run test:lab` to see it fail.

import { access, cp } from "node:fs/promises";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { runFixer, sparkline } from "../lib/fixer.ts";
import { printTimeline, Tracer } from "../lib/trace.ts";

const LAB = resolve("lab");
await access(LAB).catch(() => cp("lab-template", LAB, { recursive: true }));

const autoApprove = process.argv.includes("--yes");
const rl = createInterface({ input: process.stdin, output: process.stdout });
const confirm = async (question: string) =>
  autoApprove || (await rl.question(question)).trim().toLowerCase().startsWith("y");

console.log("🎯 Goal: make the tests in lab/ pass\n");
const tracer = new Tracer();
const result = await runFixer({ root: LAB, confirm, tracer });
rl.close();

const totalPrompt = result.promptTokens.reduce((a, b) => a + b, 0);
console.log(`\n🤖 ${result.answer}\n`);
console.log("── Trace ─────────────────────────────");
console.log(`model calls     ${result.steps}`);
console.log(`input tokens    ${totalPrompt.toLocaleString("es-ES")}  (every call resends the whole history)`);
console.log(`output tokens   ${result.completionTokens.toLocaleString("es-ES")}`);
console.log(`context/step    ${sparkline(result.promptTokens)}`);

console.log("");
printTimeline(result.spans);
console.log(`\n💾 Trace saved in ${await tracer.save()} — see it again with: npm run trace`);
