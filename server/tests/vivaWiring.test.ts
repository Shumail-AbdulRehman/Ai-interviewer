import assert from "node:assert/strict";
import { once } from "node:events";
import test, { type TestContext } from "node:test";
import { Router } from "express";
import { createAttemptReportRouter } from "../src/routes/attemptReport.route.js";
import { createStudentVivaRouter } from "../src/routes/studentViva.route.js";
import { createTeacherResultsRouter } from "../src/routes/teacherResults.route.js";
import { createVivaAssignmentRouter } from "../src/routes/vivaAssignment.route.js";

process.env.DATABASE_URL ||= "postgresql://test:test@127.0.0.1:1/viva_wiring_test";
process.env.SUPABASE_URL ||= "https://example.supabase.co";
process.env.SUPABASE_PUBLISHABLE_KEY ||= "test-key";
process.env.OPENAI_API_KEY ||= "test-key";

const { createApp } = await import("../src/app.js");
const { authMiddleware: auth } = await import("../src/middlewares/auth.middleware.js");
const { readConfig } = await import("../src/config/env.js");

const vivaRoutes = [
  ["POST", "/classrooms/class/viva-assignments"],
  ["POST", "/viva-assignments/assignment/pdf"],
  ["POST", "/viva-assignments/assignment/prepare"],
  ["GET", "/viva-assignments/assignment/prepare"],
  ["GET", "/teacher/home?classroomId=class"],
  ["GET", "/viva-assignments/assignment/class"],
  ["GET", "/viva-assignments/assignment/topics"],
  ["GET", "/viva-attempts/attempt/report"],
  ["GET", "/viva-attempts/attempt/recording"],
  ["GET", "/viva-attempts/attempt/recording/piece"],
  ["POST", "/viva-attempts/attempt/score"],
  ["POST", "/viva-attempts/attempt/review/resolve"],
  ["POST", "/viva-assignments/assignment/retakes"],
  ["POST", "/viva-attempts/attempt/mark/retry"],
  ["GET", "/student/viva"],
  ["POST", "/student/viva/assignment/join"],
] as const;

async function listen(t: TestContext, app: ReturnType<typeof createApp>) {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise<void>((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve())));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  return (method: string, path: string) => fetch(`http://127.0.0.1:${address.port}/api${path}`, { method });
}

test("all Viva routes require a bearer token before invoking their services", async t => {
  const unexpected = () => assert.fail("Unauthenticated requests must stop at auth");
  const request = await listen(t, createApp(() => Router().use(
    createVivaAssignmentRouter({
      auth, pdfUpload: unexpected,
      service: { create: unexpected, uploadPdf: unexpected, startPrepare: unexpected, getPrepareStatus: unexpected },
    }),
    createTeacherResultsRouter({
      auth, service: { getHome: unexpected, getClass: unexpected, getTopics: unexpected },
    }),
    createAttemptReportRouter({
      auth, service: { getReport: unexpected, getRecording: unexpected, getRecordingPiece: unexpected, setScore: unexpected, resolveReview: unexpected, giveRetakes: unexpected, retryMarking: unexpected },
    }),
    createStudentVivaRouter({ auth, list: unexpected, join: unexpected }),
  )));
  for (const [method, path] of vivaRoutes) {
    const response = await request(method, path);
    assert.equal(response.status, 401, `${method} ${path}`);
    assert.deepEqual(await response.json(), { error: "Unauthorized" });
  }
});

test("the production app mounts Viva routers and removes the old assignment interview endpoints", async t => {
  const request = await listen(t, createApp());
  for (const [method, path] of vivaRoutes) {
    const response = await request(method, path);
    assert.equal(response.status, 401, `${method} ${path}`);
    await response.body?.cancel();
  }
  for (const [method, path] of [
    ["POST", "/assignments/assignment/assessment-plan/generate"],
    ["POST", "/assignments/assignment/assessment-plan/review"],
    ["POST", "/assignments/assignment/publish"],
    ["POST", "/student/assignments/assignment/attempts"],
    ["GET", "/student/attempts/attempt/result"],
    ["GET", "/assignments/assignment/results"],
    ["GET", "/attempts/attempt/evaluation"],
    ["POST", "/viva-participants/participant/new-slot"],
  ]) {
    const response = await request(method, path);
    assert.equal(response.status, 404, `${method} ${path}`);
    await response.body?.cancel();
  }
});

test("Viva config defaults to provider models and the documented timing settings", () => {
  const config = readConfig({
    OPENAI_INTERVIEW_MODEL: "guide",
    OPENAI_FAST_INTERVIEW_MODEL: "live",
    OPENAI_EVALUATION_MODEL: "mark",
  });
  assert.equal(config.VIVA_GUIDE_MODEL, "guide");
  assert.equal(config.VIVA_LIVE_MODEL, "live");
  assert.equal(readConfig({ OPENAI_INTERVIEW_MODEL: "guide" }).VIVA_LIVE_MODEL, "gpt-6-luna");
  assert.equal(config.VIVA_MARKING_MODEL, "mark");
  assert.equal(config.VIVA_TIMEZONE, "Asia/Karachi");
  assert.equal(config.ELEVENLABS_STT_MODEL, "scribe_v3_live");
  assert.equal(config.ELEVENLABS_TTS_MODEL, "eleven_flash_v2_5");
  assert.equal(config.ELEVENLABS_VOICE_ID, undefined);
});

test("Viva config accepts overrides and rejects invalid settings", () => {
  const config = readConfig({
    VIVA_TIMEZONE: "America/New_York",
    VIVA_GUIDE_MODEL: "other-guide",
    VIVA_LIVE_MODEL: "other-live",
    VIVA_MARKING_MODEL: "other-mark",
    ELEVENLABS_STT_MODEL: "other-stt",
    ELEVENLABS_TTS_MODEL: "other-tts",
    ELEVENLABS_VOICE_ID: "voice",
  });
  assert.deepEqual(config, {
    ...readConfig({}),
    VIVA_TIMEZONE: "America/New_York",
    VIVA_GUIDE_MODEL: "other-guide",
    VIVA_LIVE_MODEL: "other-live",
    VIVA_MARKING_MODEL: "other-mark",
    ELEVENLABS_STT_MODEL: "other-stt",
    ELEVENLABS_TTS_MODEL: "other-tts",
    ELEVENLABS_VOICE_ID: "voice",
  });
  for (const [name, value] of [
    ["VIVA_TIMEZONE", "Invalid/Zone"],
    ["VIVA_TIMEZONE", "+03:00"],
    ["VIVA_GUIDE_MODEL", " "],
  ]) {
    assert.throws(() => readConfig({ [name]: value }), new RegExp(name));
  }
});
