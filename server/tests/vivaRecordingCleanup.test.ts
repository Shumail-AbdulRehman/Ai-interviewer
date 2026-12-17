import assert from "node:assert/strict";
import { test } from "node:test";
import { createRecordingCleanup } from "../src/viva/recording/recordingCleanup.js";

const now = new Date("2026-12-17T10:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

function fixture(rows: { id: string; createdAt: Date }[], broken: string[] = []) {
  const files = new Set(rows.map(({ id }) => `file-${id}`));
  const db = { interviewRecording: {
    async findMany({ where, take }: any) {
      return rows.filter(({ createdAt }) => createdAt < where.createdAt.lt).slice(0, take).map(({ id }) => ({ id, storagePublicId: `file-${id}` }));
    },
    async deleteMany({ where }: any) {
      assert.equal(files.has(`file-${where.id}`), false, "the file has to go first");
      rows.splice(rows.findIndex(({ id }) => id === where.id), 1);
      return { count: 1 };
    },
  } } as any;
  const clean = createRecordingCleanup({
    db, keepDays: 90, now: () => now,
    async deleteFile(publicId) { if (broken.includes(publicId)) throw new Error("offline"); files.delete(publicId); },
  });
  return { clean, rows, files };
}

test("only sound older than the limit is deleted", async () => {
  const { clean, rows, files } = fixture([{ id: "old", createdAt: daysAgo(91) }, { id: "new", createdAt: daysAgo(89) }]);
  assert.deepEqual(await clean(), { deleted: 1, failed: 0 });
  assert.deepEqual(rows.map(({ id }) => id), ["new"]);
  assert.deepEqual([...files], ["file-new"]);
  assert.deepEqual(await clean(), { deleted: 0, failed: 0 });
});

test("a file that could not be deleted keeps its row, so it is tried again", async () => {
  const { clean, rows } = fixture([{ id: "a", createdAt: daysAgo(100) }, { id: "b", createdAt: daysAgo(100) }], ["file-a"]);
  assert.deepEqual(await clean(), { deleted: 1, failed: 1 });
  assert.deepEqual(rows.map(({ id }) => id), ["a"]);
});

test("a database without the table has nothing to delete, and other faults are reported", async () => {
  const failing = (code: string) => createRecordingCleanup({
    db: { interviewRecording: { findMany: async () => { throw Object.assign(new Error("database"), { code }); } } } as any,
    keepDays: 90, now: () => now, deleteFile: async () => {},
  });
  assert.deepEqual(await failing("P2021")(), { deleted: 0, failed: 0 });
  await assert.rejects(failing("P1001")());
});
