import test from "node:test";
import assert from "node:assert/strict";

process.env.ASSIGNMENT_INTERVIEWS_ENABLED = "false";
process.env.DATABASE_URL ||= "postgresql://test:test@localhost:5432/ai_interviewer_test";
process.env.SUPABASE_URL ||= "https://example.supabase.co";
process.env.SUPABASE_PUBLISHABLE_KEY ||= "test-key";
process.env.OPENAI_API_KEY ||= "test-key";

test("disabled assignment interview stops before accessing the request or database", async () => {
  const { createAttempt } = await import("../src/controllers/student.controller.js");
  let status = 0;
  let body: unknown;
  const response = {
    status(code: number) { status = code; return this; },
    json(value: unknown) { body = value; return this; },
  };
  await createAttempt(undefined as never, response as never);
  assert.equal(status, 503);
  assert.deepEqual(body, { error: "Assignment interviews are not available yet.", code: "INTERVIEWS_UNAVAILABLE" });
});
