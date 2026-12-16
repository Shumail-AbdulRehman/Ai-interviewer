import assert from "node:assert/strict";
import test from "node:test";
import { assignmentInputSchema, assignmentPatchSchema, retakeSchema } from "../src/schemas/platform.schema.js";
const dueAt = new Date(Date.now() + 86400000);
test("new assignments default to immediate opening and an empty draft plan", () => {
  const assignment = assignmentInputSchema.parse({ title: "Binary search", dueAt });
  assert.deepEqual(assignment.assessmentPlan, { objectives: [] });
  assert.ok(assignment.opensAt < dueAt);
  assert.equal("rubric" in assignment, false);
});
test("editor duration, version, plan and deadline validation reject malformed updates", () => {
  assert.equal(assignmentInputSchema.safeParse({ title: "DSA", dueAt, targetDurationMinutes: 15, maxDurationMinutes: 10 }).success, false);
  assert.equal(assignmentInputSchema.safeParse({ title: "DSA", dueAt: new Date(0) }).success, false);
  assert.equal(assignmentPatchSchema.safeParse({ title: "DSA" }).success, false);
  assert.equal(assignmentPatchSchema.safeParse({ expectedVersion: 1, assessmentPlan: { objectives: [{ id: "one" }] } }).success, false);
  assert.equal(retakeSchema.safeParse({ opensAt: dueAt, closesAt: new Date(0) }).success, false);
});
