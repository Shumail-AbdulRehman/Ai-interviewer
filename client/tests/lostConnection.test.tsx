import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { classView, report } from "../e2e/fixtures/vivaData";
import { lostConnection } from "@/lib/liveViewModel";
import { disconnectionsText } from "@/lib/studentReportModel";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { vivaPaths, vivaRoutes } from "@/lib/vivaRoutes";
import { initialVivaSession, vivaSessionFlags, type VivaSessionState } from "@/lib/vivaSessionReducer";
import type { StudentReport as Report } from "@/lib/vivaTypes";
import GetReady from "@/pages/student/GetReady";
import { LiveInterviewScreen } from "@/pages/student/LiveInterview";
import StudentReport from "@/pages/teacher/StudentReport";
import { card } from "./support/courses";
import { renderPage, textOf } from "./support/render";

const noop = () => {};
function live(overrides: Partial<VivaSessionState>) {
  const state: VivaSessionState = { ...initialVivaSession, phase: "reconnecting", question: "Why?", questionId: "q", questionFinal: true, topicIndex: 1, topicCount: 5, ...overrides };
  const voice = { ...state, ...vivaSessionFlags(state), requestRepeat: noop, requestTime: noop, leave: noop };
  return textOf(renderToStaticMarkup(<MemoryRouter><LiveInterviewScreen title="Hash tables" voice={voice} onRetry={noop} /></MemoryRouter>));
}
const offline = (returnsLeft: number) => ({ returnWithinSec: 300, returnsLeft });

test("the countdown goes down to zero and says how many returns are left", () => {
  const at = (now: number, returnsLeft = 3) => lostConnection({ returnBy: 300_000, offline: offline(returnsLeft) }, now);
  assert.deepEqual([0, 500, 60_001, 299_500, 300_000, 400_000].map(now => at(now)?.timeLeft), ["5:00", "5:00", "4:00", "0:01", "0:00", "0:00"]);
  assert.deepEqual([3, 1, 0].map(left => at(0, left)?.returns), [
    "You can still come back 3 times.", "You can still come back 1 time.", "You have no returns left. Only a very short break is possible now.",
  ]);
  assert.equal(lostConnection({ returnBy: null, offline: offline(3) }, 0), null);
});

test("while offline the student sees the question, the time left and what to do", () => {
  const text = live({ returnBy: Date.now() + 120_000, offline: offline(2) });
  assert.match(text, /Reconnecting\. Your interview is saved\. Why\?/);
  assert.match(text, /2:00 left to come back\. The interview clock has stopped\. Check your Wi-Fi, or use mobile data\..*You can still come back 2 times\./);
});

test("an older server that sends no limits keeps the plain reconnecting screen", () => {
  assert.doesNotMatch(live({}), /left to come back/);
});

test("back again, the student reads that the interview goes on", () => {
  assert.match(live({ phase: "examiner", resumed: true }), /You’re back\. The interview goes on where you left off\./);
  assert.doesNotMatch(live({ phase: "examiner", resumed: false }), /You’re back/);
});

test("the rules are on the page before the interview starts, with the server's numbers", () => {
  const draw = (offlineLimits?: object) => textOf(renderPage({
    path: vivaPaths.getReady, at: vivaRoutes.getReady("a1"), element: <GetReady />,
    data: [[vivaKeys.studentInterviews(), [{ ...card("a1", "open", { closesAt: new Date(Date.now() + 3_600_000).toISOString() }) }]],
      [["me"], { data: { accountRole: "STUDENT", email: "student@example.test", onboardingRequired: false, offlineLimits } }]],
  }));
  assert.match(draw({ totalSec: 300, returns: 3 }), /If your internet drops The interview waits for you\. You can come back 3 times, within 5 minutes in total\./);
  assert.doesNotMatch(draw(), /internet drops/);
});

const drawReport = (attempt: Partial<Report["attempt"]>, change: Partial<Report> = {}) => textOf(renderPage({
  path: vivaPaths.report, at: vivaRoutes.report("at1"), element: <StudentReport />,
  data: [[vivaKeys.report("at1"), { ...report, ...change, attempt: { ...report.attempt, ...attempt } }], [vivaKeys.class(report.attempt.assignmentId), classView]],
}));

test("the report tells how often and how long the student was offline, and nothing when it never happened", () => {
  const text = (count: number, offlineSec: number) => disconnectionsText({ ...report.attempt, disconnections: { count, offlineSec } });
  assert.deepEqual([text(0, 0), text(1, 45), text(2, 260)], [null, "Lost connection 1 time, 45 s offline", "Lost connection 2 times, 4 min 20 s offline"]);
  assert.equal(disconnectionsText({ ...report.attempt, disconnections: undefined }), null);
  assert.match(drawReport({ disconnections: { count: 2, offlineSec: 260 } }), /Lost connection 2 times, 4 min 20 s offline/);
});

test("only an interview that ended this way offers a retake beside the reason", () => {
  const flagged = { needsReview: true, reviewReasons: ["connection_lost"] };
  const lost = drawReport({ connectionLost: true, participantId: "p1" }, flagged);
  assert.match(lost, /Check this mark\. The student’s internet connection was lost and they did not come back in time\..*Give retake Mark is fine/);
  assert.doesNotMatch(drawReport({ connectionLost: false, participantId: "p1" }, { needsReview: true, reviewReasons: ["low_confidence"] }), /Give retake/);
  assert.doesNotMatch(drawReport({ connectionLost: true, participantId: "p1" }, { ...flagged, needsReview: false }), /Give retake/);
});
