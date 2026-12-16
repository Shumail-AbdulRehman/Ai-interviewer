import assert from "node:assert/strict";
import test from "node:test";
import { sweepStalledPreparation } from "../src/viva/jobs/sweepStalledPreparation.js";
import { VIVA_PREPARE_QUEUE } from "../src/viva/queues.js";

test("only a stale preparation without a live job becomes retryable", async () => {
  const now = new Date("2026-12-11T15:00:00Z");
  const updatedAt = new Date("2026-12-11T14:55:00Z");
  const ids = ["created", "retry", "active", "failed", "missing", "newer-version"];
  const writes: unknown[] = [];
  const sweep = sweepStalledPreparation({
    db: { assignment: {
      async findMany({ where }) {
        assert.deepEqual(where, { prepareStatus: "PREPARING", updatedAt: { lt: new Date("2026-12-11T14:58:00Z") } });
        return ids.map(id => ({ id, version: 2, updatedAt }));
      },
      async updateMany({ where, data }) {
        assert.deepEqual(where, { id: where.id, version: 2, updatedAt, prepareStatus: "PREPARING" });
        assert.equal(data.prepareStatus, "FAILED");
        assert.deepEqual(data.prepareError, { code: "PREPARE_INTERRUPTED", message: "Preparation was interrupted. Try again to resume." });
        writes.push(where.id);
        return { count: where.id === "newer-version" ? 0 : 1 };
      },
    } },
    boss: {
      async findJobs(queue, { key }) {
        assert.equal(queue, VIVA_PREPARE_QUEUE);
        return key === "missing" ? [] : [{ state: key === "newer-version" ? "failed" : key }];
      },
    },
    now: () => now,
  });
  assert.equal(await sweep(), 2);
  assert.deepEqual(writes, ["failed", "missing", "newer-version"]);
});
