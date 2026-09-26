import assert from "node:assert/strict";
import test from "node:test";
import { snapshotObjectives } from "../src/controllers/result.controller.js";

test("teacher review projects frozen objective labels only", () => {
  const snapshot = { blueprint: { learningObjectives: [{ id: "design", label: "Design choices", description: "private description" }, { id: "tests", label: "Test strategy", requiredEvidence: ["private detail"] }] }, material: { text: "private source" } };
  assert.deepEqual(snapshotObjectives(snapshot), [{ id: "design", label: "Design choices" }, { id: "tests", label: "Test strategy" }]);
});

test("teacher review tolerates legacy or malformed snapshot labels", () => {
  assert.deepEqual(snapshotObjectives(null), []);
  assert.deepEqual(snapshotObjectives({ blueprint: { learningObjectives: "bad" } }), []);
  assert.deepEqual(snapshotObjectives({ blueprint: { learningObjectives: [{ id: "legacy", label: " " }, null, { id: 3 }] } }), [{ id: "legacy", label: "Assessment criterion 1" }]);
});
