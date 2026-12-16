import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { teacherCourses } from "../e2e/fixtures/courseData";
import { classView } from "../e2e/fixtures/vivaData";
import { deadlineIso, deadlinePreview, fileSize, pdfErrorText } from "@/lib/newAssignmentModel";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { vivaPaths } from "@/lib/vivaRoutes";
import type { PrepareStatus } from "@/lib/vivaTypes";
import NewAssignment, { assignmentSubmission } from "@/pages/teacher/NewAssignment";
import { PrepareChecklist } from "@/pages/teacher/PrepareProgress";
import { renderPage, textOf } from "./support/render";

const pdf = new File(["%PDF-1.4"], "hash-tables.pdf", { type: "application/pdf" });
const fields = { title: "  Hash tables  ", date: "2030-12-17", time: "23:59" };
const zone = "Asia/Karachi";
const deadline = "2030-12-17T18:59:00.000Z";

test("creating sends the trimmed title, the PDF and the deadline in the course time zone", () => {
  assert.deepEqual(assignmentSubmission(fields, pdf, zone, Date.parse(deadline) - 1), { body: { title: "Hash tables", deadline }, pdf });
  assert.equal(deadlineIso("2030-12-17", "23:59", "Europe/London"), "2030-12-17T23:59:00.000Z");
});

test("a past, incomplete or impossible deadline and a missing PDF stop it, each with its own words", () => {
  assert.deepEqual(assignmentSubmission(fields, pdf, zone, Date.parse(deadline)), { errors: { deadline: "Choose a deadline in the future." } });
  assert.deepEqual(assignmentSubmission({ ...fields, time: "" }, pdf, zone, 0), { errors: { deadline: "Choose a deadline date and time." } });
  assert.deepEqual(assignmentSubmission({ ...fields, title: "ab" }, null, zone, 0), { errors: { title: "Enter a title between 3 and 120 characters.", pdf: "Choose an assignment PDF." } });
  assert.equal(deadlineIso("2030-02-31", "10:00", zone), undefined);
});

test("the preview tells students the same moment", () => {
  assert.equal(deadlinePreview("2030-12-17", "23:59", zone), "Take it any time before Tuesday 17 December, 11:59 pm");
  assert.equal(deadlinePreview("", "23:59", zone), "Choose a deadline");
});

test("file sizes and the scanned PDF message are readable", () => {
  assert.deepEqual([fileSize(10), fileSize(2500), fileSize(3.5 * 1024 * 1024)], ["1 KB", "3 KB", "3.5 MB"]);
  assert.match(pdfErrorText({ code: "PDF_NO_TEXT", message: "x" }), /scan with no readable text/);
  assert.equal(pdfErrorText({ code: "PDF_TEXT_UNREADABLE", message: "Try another file." }), "Try another file.");
});

const form = (search: string) => renderPage({ path: vivaPaths.newAssignment, at: `${vivaPaths.newAssignment}${search}`, element: <NewAssignment />, data: [[vivaKeys.courses(), teacherCourses(classView, false, 0)]] });

test("the form starts at the end of the day and shows what the course's students will see", () => {
  const html = form("?classroomId=c1");
  assert.match(html, /<input[^>]*type="date"/);
  assert.match(html, /<input[^>]*type="time"[^>]*value="23:59"|<input[^>]*value="23:59"[^>]*type="time"/);
  assert.match(html, /<button[^>]*type="submit"[^>]*>Create assignment/);
  assert.match(html, /href="\/teacher\/courses\/c1\/assignments"[^>]*>Cancel/);
  assert.match(textOf(html), /What your 4 students will see Data Structures Untitled assignment Choose a deadline/);
});

test("without a course the teacher picks one first", () => {
  const html = form("");
  assert.match(textOf(html), /Which course is it for\? DS Data Structures CS-212 · 4 students OS Operating Systems CS-330 · 31 students/);
  assert.doesNotMatch(html, /type="date"/);
});

const preparing: PrepareStatus = { status: "PREPARING", step: "MAKE_AUDIO", steps: [{ key: "BUILD_GUIDE", state: "done", detail: "Found 5 topics" }], studentCount: 42, error: null };
const steps = (status: PrepareStatus, pages?: number) => [...renderToStaticMarkup(<PrepareChecklist status={status} pdfPages={pages} />).matchAll(/<li[^>]*?(aria-current="step")?[^>]*>(.*?)<\/li>/g)].map(([, , row]) => textOf(row));

test("preparation shows what is done, what is running and what waits", () => {
  assert.deepEqual(steps(preparing, 6), [
    "Read the PDF, 6 pages Done", "Found 5 topics Done", "Write the questions and record the examiner’s voice In progress", "Open it to 42 students Waiting",
  ]);
  assert.equal(renderToStaticMarkup(<PrepareChecklist status={preparing} />).match(/aria-current="step"/g)?.length, 1);
});

test("the last step runs until it is published, and a failure or retry names the step", () => {
  for (const step of ["SCHEDULE", "PUBLISH"] as const) assert.match(steps({ ...preparing, step })[3], /In progress$/);
  assert.ok(steps({ ...preparing, status: "READY", step: "DONE" }).every(row => row.endsWith("Done")));
  const error = { code: "GUIDE_INVALID", message: "Could not prepare it." };
  assert.match(steps({ ...preparing, status: "FAILED", error })[2], /Stopped$/);
  assert.match(steps({ ...preparing, error })[2], /Trying again$/);
});
