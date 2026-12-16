import assert from "node:assert/strict";
import test from "node:test";
import { createStudentSlotReconciler } from "../src/viva/schedule/reconcileStudentSlots.js";

test("the approval sweep scopes to the classroom and keeps scheduling after one failure", async () => {
  const now = new Date("2026-12-11T20:00:00Z");
  const scheduled: string[] = [];
  const failures: string[] = [];
  const reconcile = createStudentSlotReconciler({
    db: { assignment: {
      async findMany({ where }) {
        assert.deepEqual(where, {
          id: undefined, classroomId: "approved-class", prepareStatus: "READY", status: "PUBLISHED",
          interviewFrom: { not: null }, interviewTo: { not: null }, dueAt: { gt: now },
        });
        return [{ id: "failed" }, { id: "ready" }];
      },
    } },
    async schedule({ assignmentId, publish }) {
      assert.equal(publish, undefined);
      scheduled.push(assignmentId);
      if (assignmentId === "failed") throw new Error("Conflict");
      return { created: 1, skipped: 2 };
    },
    now: () => now,
    onError: id => failures.push(id),
  });
  assert.deepEqual(await reconcile({ classroomId: "approved-class" }), { assignments: 2, scheduled: 1, failed: 1 });
  assert.deepEqual(scheduled, ["failed", "ready"]);
  assert.deepEqual(failures, ["failed"]);
  assert.equal(now.toISOString(), "2026-12-11T20:00:00.000Z");
});
