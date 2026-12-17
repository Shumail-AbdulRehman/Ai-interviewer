import assert from "node:assert/strict";
import { test } from "node:test";
import { createRecordingStore } from "../src/viva/recording/recordingStore.js";

const now = new Date("2026-12-17T10:00:00Z");
const piece = { speaker: "USER", messageSequence: 2, startMs: 10, durationMs: 20, mimeType: "audio/wav", audio: Buffer.from("sound") } as const;

function fixture(upload: (input: Record<string, unknown>) => Promise<void> = async () => {}) {
  const calls: [string, any][] = [];
  const store = createRecordingStore({
    attemptId: "attempt", now: () => now,
    db: { interviewRecording: {
      async create({ data }: any) { calls.push(["create", data]); return { id: "row" }; },
      async updateMany({ where, data }: any) { calls.push(["update", { ...where, ...data }]); return { count: 1 }; },
    } } as any,
    upload: (async (input: Record<string, unknown>) => { calls.push(["upload", input]); await upload(input); }) as any,
  });
  return { store, calls };
}

test("the row is written before the file, and is marked once the file is there", async () => {
  const { store, calls } = fixture();
  assert.equal(await store.save(piece), "row");
  assert.deepEqual(calls.map(([name]) => name), ["create", "upload", "update"]);
  const [[, row], [, file], [, mark]] = calls;
  assert.match(row.storagePublicId, /^viva\/recordings\/attempt\/[0-9a-f]{32}\.wav$/);
  assert.equal(file.publicId, row.storagePublicId);
  assert.equal(row.bytes, 5);
  assert.equal("audio" in row, false);
  assert.equal(row.uploadedAt, undefined);
  assert.deepEqual(mark, { id: "row", uploadedAt: now });
});

test("a failed upload leaves a row that is never shown and is deleted later", async () => {
  const { store, calls } = fixture(async () => { throw new Error("offline"); });
  await assert.rejects(store.save({ ...piece, mimeType: "audio/mpeg" }), /offline/);
  assert.deepEqual(calls.map(([name]) => name), ["create", "upload"]);
  assert.match(calls[0][1].storagePublicId, /\.mp3$/);
});
