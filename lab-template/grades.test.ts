import { test } from "node:test";
import assert from "node:assert/strict";
import { average, finalGrade, passes } from "./grades.ts";

test("the lab grade is the average of every lab", () => {
  assert.equal(average([6, 7, 8]), 7);
});

test("final grade weighs labs 40% and exam 60%", () => {
  assert.equal(finalGrade({ name: "Marta", labs: [7, 8, 9], exam: 6 }), 6.8);
});

test("final grade is rounded to one decimal", () => {
  assert.equal(finalGrade({ name: "Pau", labs: [7.9], exam: 6.2 }), 6.9);
});

test("a 5.0 is a pass", () => {
  assert.equal(passes({ name: "Laia", labs: [5], exam: 5 }), true);
});

test("an exam of exactly 3.5 is enough if the average passes", () => {
  assert.equal(passes({ name: "Jordi", labs: [10], exam: 3.5 }), true);
});

test("an exam below 3.5 fails even with great labs", () => {
  assert.equal(passes({ name: "Nil", labs: [10], exam: 3.4 }), false);
});
