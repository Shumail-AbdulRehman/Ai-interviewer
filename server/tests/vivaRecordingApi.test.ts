import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import express from "express";
import type { AuthRequest } from "../src/middlewares/auth.middleware.js";
import { createAttemptReportRouter } from "../src/routes/attemptReport.route.js";
import { interviewRecordingSchema } from "../src/viva/contracts/dto.js";
import { createRecordingAccess } from "../src/viva/recording/recordingAccess.js";
import { createAttemptReportService } from "../src/viva/results/teacherActions.js";

const createdAt = new Date("2026-12-17T10:00:00Z");
const row = (id: string, attemptId: string, more: object = {}) => ({
  id, attemptId, speaker: "USER", messageSequence: 2, startMs: 20, durationMs: 1_000, mimeType: "audio/wav",
  storagePublicId: `file-${id}`, uploadedAt: createdAt, createdAt, ...more,
});
const rows = [
  row("answer", "attempt-1"),
  row("question", "attempt-1", { speaker: "ASSISTANT", messageSequence: 1, startMs: 0, mimeType: "audio/mpeg" }),
  row("unfinished", "attempt-1", { uploadedAt: null }),
  row("other", "attempt-2"),
];

async function serve(t: TestContext, { user = { id: "owner", accountRole: "TEACHER" }, tableMissing = false } = {}) {
  const missing = () => { if (tableMissing) throw Object.assign(new Error("no table"), { code: "P2021" }); };
  const downloads: string[] = [];
  const recordings = createRecordingAccess({
    keepDays: 90,
    async download(publicId, format) { downloads.push(`${publicId}:${format}`); return Buffer.from(`sound of ${publicId}`); },
    db: { interviewRecording: {
      async findMany({ where }: any) {
        missing();
        assert.deepEqual(where.uploadedAt, { not: null });
        return rows.filter(item => item.attemptId === where.attemptId && item.uploadedAt).toSorted((a, b) => a.startMs - b.startMs);
      },
      async findFirst({ where }: any) {
        missing();
        return rows.find(item => item.id === where.id && item.attemptId === where.attemptId && item.uploadedAt) ?? null;
      },
    } } as any,
  });
  const service = createAttemptReportService({
    recordings, now: () => createdAt, canTeach: async () => true,
    db: { assignmentInterviewAttempt: {
      findUnique: async ({ where }: any) => where.id.startsWith("attempt")
        ? { participant: { assignment: { classroom: { id: "class", ownerId: "owner" } } } } : null,
    } } as any,
  });
  const app = express().use(createAttemptReportRouter({
    service, auth: (req: AuthRequest, _res, next) => { req.user = user as AuthRequest["user"]; next(); },
  }));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/viva-attempts`;
  return { get: (path: string) => fetch(`${base}/${path}`), downloads };
}

test("the teacher gets the stored pieces in order and the day they are deleted", async t => {
  const { get } = await serve(t);
  const response = await get("attempt-1/recording");
  assert.equal(response.status, 200);
  assert.deepEqual(interviewRecordingSchema.parse(await response.json()), {
    pieces: [
      { id: "question", speaker: "examiner", sequence: 1, startMs: 0, durationMs: 1_000 },
      { id: "answer", speaker: "student", sequence: 2, startMs: 20, durationMs: 1_000 },
    ],
    deletedOn: "2027-03-17T10:00:00.000Z",
  });
});

test("the sound comes through the API with its type and is not cached", async t => {
  const { get, downloads } = await serve(t);
  const response = await get("attempt-1/recording/answer");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "audio/wav");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(await response.text(), "sound of file-answer");
  assert.equal((await get("attempt-1/recording/question")).headers.get("content-type"), "audio/mpeg");
  assert.deepEqual(downloads, ["file-answer:wav", "file-question:mp3"]);
});

test("a piece of another interview, an unfinished piece and an unknown interview are not found", async t => {
  const { get, downloads } = await serve(t);
  for (const path of ["attempt-1/recording/other", "attempt-1/recording/unfinished", "attempt-1/recording/none", "nothing/recording", "nothing/recording/answer"]) {
    assert.equal((await get(path)).status, 404, path);
  }
  assert.deepEqual(downloads, []);
});

test("students and other teachers cannot list or hear anything", async t => {
  for (const user of [{ id: "owner", accountRole: "STUDENT" }, { id: "someone", accountRole: "TEACHER" }]) {
    const { get, downloads } = await serve(t, { user });
    for (const path of ["attempt-1/recording", "attempt-1/recording/answer"]) assert.equal((await get(path)).status, 403, `${user.accountRole} ${path}`);
    assert.deepEqual(downloads, []);
  }
});

test("a database without the table behaves as if nothing was recorded", async t => {
  const { get } = await serve(t, { tableMissing: true });
  assert.deepEqual(await (await get("attempt-1/recording")).json(), { pieces: [], deletedOn: null });
  assert.equal((await get("attempt-1/recording/answer")).status, 404);
});
