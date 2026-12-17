import assert from "node:assert/strict";
import test from "node:test";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { vivaPaths, vivaRoutes } from "@/lib/vivaRoutes";
import GetReady from "@/pages/student/GetReady";
import { card } from "./support/courses";
import { renderPage, textOf } from "./support/render";

const closesAt = new Date(Date.now() + 3_600_000).toISOString();
const draw = (recordingDays?: number | null) => textOf(renderPage({
  path: vivaPaths.getReady, at: vivaRoutes.getReady("a1"), element: <GetReady />,
  data: [[vivaKeys.studentInterviews(), [{ ...card("a1", "open", { closesAt }) }]],
    [["me"], { data: { accountRole: "STUDENT", email: "student@example.test", onboardingRequired: false, recordingDays } }]],
}));

test("a student reads before Start that the interview is recorded, who can hear it and for how long", () => {
  assert.match(draw(90), /This interview is recorded Your teacher can listen to it\. The audio is deleted after 90 days\. Start interview/);
  assert.match(draw(30), /after 30 days/);
});

test("nothing is said when interviews are not recorded", () => {
  for (const days of [null, undefined]) assert.doesNotMatch(draw(days), /is recorded/);
});
