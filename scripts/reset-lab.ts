// Puts the buggy code back in lab/, so you can run the fixer again from scratch.
import { cp, rm } from "node:fs/promises";

await rm("lab", { recursive: true, force: true });
await cp("lab-template", "lab", { recursive: true });
console.log("lab/ is back to the buggy version. Try: npm run test:lab");
