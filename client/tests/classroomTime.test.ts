import assert from "node:assert/strict";
import test from "node:test";
import { classroomDateToIso, formatClassroomDate } from "../src/lib/classroomTime.ts";

test("classroom wall time converts to UTC and back", () => {
  assert.equal(classroomDateToIso("2026-09-24T12:00", "Asia/Karachi"), "2026-09-24T07:00:00.000Z");
  assert.equal(formatClassroomDate("2026-09-24T07:00:00.000Z", "Asia/Karachi"), "2026-09-24T12:00");
});

test("spring clock change rejects a nonexistent local time", () => {
  assert.throws(() => classroomDateToIso("2026-03-08T02:30", "America/New_York"), /does not exist/);
});

test("autumn clock change rejects an ambiguous local time", () => {
  assert.throws(() => classroomDateToIso("2026-11-01T01:30", "America/New_York"), /occurs twice/);
});
