import assert from "node:assert/strict";
import test from "node:test";
import axios from "axios";
import { renderToStaticMarkup } from "react-dom/server";
import { teacherCourses } from "../e2e/fixtures/courseData";
import { classView } from "../e2e/fixtures/vivaData";
import { giveRetakes } from "@/api/viva.api";
import { RetakeFeedback, RetakePanel, submitSelectedRetakes } from "@/components/viva/RetakePanel";
import { classStudents } from "@/lib/classSummary";
import { interviewDays, lengthText, stillToFinish, windowText } from "@/lib/resultsModel";
import { supabase } from "@/lib/supabase";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { vivaPaths, vivaRoutes } from "@/lib/vivaRoutes";
import type { ClassView, GiveRetakesBody, StudentRow } from "@/lib/vivaTypes";
import AssignmentClass from "@/pages/teacher/AssignmentClass";
import { renderPage, textOf } from "./support/render";

const { students, header } = classView;
const statuses = [
  ["not_taken", "Not taken yet"], ["missed_deadline", "Missed deadline"], ["in_interview", "Interviewing now"], ["marking", "Marking"], ["marking_failed", "Marking failed"],
  ["marked", "Marked"], ["edited", "Marked, you edited"], ["retake_open", "Retake until Fri 20 Dec, 7:00 pm"],
] as const satisfies readonly [StudentRow["status"], string][];
const everyStatus = { ...classView, students: statuses.map(([status]) => ({
  ...students[0], status, needsReview: false, participantId: status, name: status, roll: null,
  retakeClosesAt: status === "retake_open" ? "2030-12-20T14:00:00Z" : null, score: status === "marked" || status === "edited" ? 5 : null,
})) };

function results(view: ClassView | Error, search = "?classroomId=c1") {
  return renderPage({ path: vivaPaths.assignment, at: vivaRoutes.assignment(header.id, search), element: <AssignmentClass />, data: [[vivaKeys.class(header.id), view], [vivaKeys.courses(), teacherCourses(classView, true, 0)]] });
}
const rows = (html: string) => [...(html.match(/<tbody[^>]*>(.*?)<\/tbody>/)?.[1] ?? "").matchAll(/<tr[^>]*>(.*?)<\/tr>/g)].map(([, row]) => row);

test("each status has its own words, and a retake shows its deadline in the course time zone", () => {
  const table = rows(results(everyStatus));
  for (const [status, label] of statuses) {
    const row = table.find(entry => entry.includes(`aria-label="Select ${status}"`));
    assert.ok(row, status);
    assert.match(row, new RegExp(`<span class="st[^"]*">${label}</span>`));
  }
});

test("the Not taken address opens with that filter", () => {
  const html = results(everyStatus, "?classroomId=c1&filter=not_taken");
  assert.match(html, /aria-pressed="true"[^>]*>Not taken/);
  assert.deepEqual(rows(html).map(row => row.match(/Select ([^"]+)"/)?.[1]), ["missed_deadline", "not_taken"]);
});

test("the page says where the class stands and what to do next", () => {
  const html = results(classView);
  const text = textOf(html);
  for (const part of [
    "Closed Tue 17 Dec, 11:00 pm", "See the 5 topics", "Deletion with tombstones is the gap. 1 student shared this mistake: Deleting just sets the slot to empty.",
    "Taken 2 of 4", "Interviewing now 0", "Median 5.3 / 10", "Below 5 1", "Average length 8:05", "What to teach again", "Marks out of 10", "Interviews each day 2 students did not take it",
    "2 students missed the deadline.", "Select these 2", "Export marks", "Check 1 mark",
  ]) assert.ok(text.includes(part), part);
  assert.match(html, /href="\/teacher\/attempts\/at1\?classroomId=c1"[^>]*>Check 1 mark/);
  assert.match(html, /aria-label="Deletion with tombstones: 0 understood, 1 partly, 1 not understood"/);
  assert.match(html, /<th scope="row"><a[^>]*href="\/teacher\/attempts\/at2\?classroomId=c1"/);
});

test("a failed request, an open assignment nobody took and a course without students each have their own page", () => {
  assert.match(textOf(results(new Error("Connection lost"))), /Connection lost.*Try again/);
  const open = { ...header, deadlinePassed: false, state: "open" as const, taken: 0, notTaken: 4 };
  const fresh = { ...classView, header: open, interviewed: 0, topics: [], median: null, distribution: Array<number>(11).fill(0), students: students.map(student => ({ ...student, attemptId: null, status: "not_taken" as const, score: null, needsReview: false, takenAt: null })) };
  const text = textOf(results(fresh));
  assert.match(text, /Open until Tue 17 Dec, 11:00 pm.*Nobody has taken it yet\..*Median None/);
  assert.doesNotMatch(text, /What to teach again|missed the deadline/);
  assert.match(textOf(results({ ...fresh, students: [], total: 0 })), /No students in this course yet Anyone you approve before .* can take it\. Invite students/);
  for (const [state, words] of [["preparing", "still being prepared"], ["failed", "could not be prepared"]] as const) {
    assert.match(textOf(results({ ...fresh, header: { ...open, state } })), new RegExp(`${words} See progress`));
  }
});

test("interviews per day run from the first one to the deadline, with days still to come", () => {
  const taken = ["2026-12-10T20:00:00Z", "2026-12-12T08:00:00Z", "2026-12-12T09:00:00Z"].map(takenAt => ({ takenAt })); // the first is already the 11th in Karachi
  const days = interviewDays(taken, "2026-12-20T18:00:00Z", Date.parse("2026-12-12T10:00:00Z"), "Asia/Karachi");
  assert.deepEqual(days.map(({ date, count, today, later }) => [date, count, today, later]), [
    ["2026-12-11", 1, false, false], ["2026-12-12", 2, true, false], ["2026-12-13", 0, false, true], ["2026-12-14", 0, false, true],
  ]);
  assert.equal(interviewDays(taken, "2027-01-20T18:00:00Z", Date.parse("2027-01-10T10:00:00Z"), "Asia/Karachi").length, 7);
  assert.deepEqual(interviewDays([{ takenAt: null }], "2026-12-20T18:00:00Z", 0), []);
});

test("small texts", () => {
  assert.deepEqual([lengthText(485), lengthText(59.6), lengthText(null)], ["8:05", "1:00", "None"]);
  assert.equal(windowText({ ...header, deadlinePassed: false, state: "preparing" }, "Asia/Karachi"), "Deadline Tue 17 Dec, 11:00 pm");
  assert.deepEqual([[0, 0, true], [1, 0, true], [2, 1, false], [0, 0, false]].map(([notTaken, inInterview, closed]) => stillToFinish({ ...header, notTaken, inInterview } as ClassView["header"], Boolean(closed))),
    ["Everyone took it", "1 student did not take it", "3 students still to finish", "Everyone has taken it"]);
});

test("a retake for two students sends their ids and the exact moment in the course time zone", async t => {
  const selected = classStudents(students, "not_taken", "").map(student => student.participantId);
  const requests: { url: string; body: GiveRetakesBody }[] = [];
  t.mock.method(supabase.auth, "getSession", async () => ({ data: { session: { access_token: "test-token" } } }));
  t.mock.method(axios, "post", async (url: string, body: GiveRetakesBody) => {
    requests.push({ url, body });
    return { data: { granted: [], skipped: [] } };
  });
  const fields = new FormData();
  fields.set("date", "2030-12-18");
  fields.set("time", "23:59");
  fields.set("note", "  Missed the deadline.  ");
  let response: ReturnType<typeof giveRetakes> | undefined;
  const submit = (body: GiveRetakesBody) => { response = giveRetakes(header.id, body); };
  const html = renderToStaticMarkup(<RetakePanel pending={false} onCancel={() => {}} onSubmit={submit} participantIds={selected} />);
  assert.match(html, /Retake open until.*name="date".*name="time"[^>]*value="23:59".*Give retake to 2/);
  assert.equal(submitSelectedRetakes(selected, fields, submit, "Asia/Karachi", Date.parse("2030-12-16T00:00:00Z")), undefined);
  await response;
  assert.equal(requests.length, 1);
  assert.ok(requests[0].url.endsWith("/viva-assignments/a1/retakes"));
  assert.deepEqual(requests[0].body, { participantIds: ["p3", "p4"], closesAt: "2030-12-18T18:59:00.000Z", note: "Missed the deadline." });
});

test("an incomplete or past retake deadline makes no request", () => {
  const fields = new FormData();
  const submit = () => assert.fail("submitted an invalid deadline");
  assert.match(submitSelectedRetakes(["p3"], fields, submit) ?? "", /date and time/);
  fields.set("date", "2030-12-17");
  fields.set("time", "23:59");
  assert.match(submitSelectedRetakes(["p3"], fields, submit, "Asia/Karachi", Date.parse("2030-12-18T00:00:00Z")) ?? "", /future/);
  assert.match(submitSelectedRetakes([], fields, submit, "Asia/Karachi", 0) ?? "", /at least one/);
  assert.match(submitSelectedRetakes(Array<string>(201).fill("p"), fields, submit, "Asia/Karachi", 0) ?? "", /200/);
});

test("the answer names who got a retake and why others were skipped", () => {
  const text = textOf(renderToStaticMarkup(<RetakeFeedback students={students} result={{
    granted: [{ participantId: "p1", closesAt: "2030-12-20T14:00:00Z" }],
    skipped: [{ participantId: "p3", reason: "in_interview" }, { participantId: "p4", reason: "not_in_assignment" }],
  }} />));
  assert.equal(text, "Retake given to 1 student Hamza Raza 2 students skipped Bilal Siddiqi . Interviewing now. Sara Ali . No longer in this assignment.");
});
