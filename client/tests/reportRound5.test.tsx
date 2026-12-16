import assert from "node:assert/strict";
import test from "node:test";
import { QueryClient } from "@tanstack/react-query";
import axios from "axios";
import { renderToStaticMarkup } from "react-dom/server";
import { teacherCourse, teacherCourses } from "../e2e/fixtures/courseData";
import { classView, report, topicGuide } from "../e2e/fixtures/vivaData";
import { SpokenText } from "@/components/viva/SpokenText";
import { supabase } from "@/lib/supabase";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { vivaPaths, vivaRoutes } from "@/lib/vivaRoutes";
import type { SetScoreBody, StudentReport as Report, TopicGuideView } from "@/lib/vivaTypes";
import StudentReport, { scoreOverrideMutation } from "@/pages/teacher/StudentReport";
import Topics from "@/pages/teacher/Topics";
import { renderPage, textOf } from "./support/render";

const search = "?classroomId=c1";
const draw = (data: Report | Error = report, id = report.attempt.id) => renderPage({
  path: vivaPaths.report, at: vivaRoutes.report(id, search), element: <StudentReport />,
  data: [[vivaKeys.report(id), data], [vivaKeys.class(report.attempt.assignmentId), classView], [vivaKeys.courses(), teacherCourses(classView, true, 0)], [vivaKeys.course("c1"), teacherCourse(classView)]],
});

test("the exact wrong words are marked, once, where understanding broke", () => {
  const html = draw();
  assert.equal(html.match(/Understanding broke here/g)?.length, 1);
  const trail = html.slice(html.indexOf("Understanding broke here"), html.indexOf('id="transcript"'));
  assert.match(trail, /<mark class="w">search phir bhi chalti rahegi<\/mark>/);
  assert.match(textOf(trail), /What is wrong .* The right idea Leave a tombstone/);
});

test("the transcript is a section of its own, always open, with topics, speakers and times", () => {
  const html = draw();
  const section = html.match(/<section class="topic" id="transcript".*?<\/section>/)?.[0] ?? "";
  assert.match(html, /<a href="#transcript">/);
  assert.doesNotMatch(section, /<details|<button/);
  assert.match(textOf(section), /^Full transcript Everything that was said, 3 answers .*Deletion with tombstones Examiner .* 0:00 Hamza Slot ko empty kar do\. 0:20/);
  assert.match(section, /<input[^>]*type="search"[^>]*aria-label="Search the transcript"/);
});

test("a sentence that mixes Urdu and English keeps its reading order", () => {
  const html = renderToStaticMarkup(<SpokenText text="جب load زیادہ ہو" />);
  assert.equal(html, '<span lang="ur">جب</span> load <span lang="ur">زیادہ ہو</span>');
  // A bdi or a dir of its own would hide the Urdu from dir="auto" on the paragraph.
  assert.doesNotMatch(draw(), /<bdi|dir="rtl"/);
});

test("the neighbours, the class and the course stay one click away", () => {
  const html = draw();
  assert.match(html, /href="\/teacher\/attempts\/at2\?classroomId=c1"[^>]*>Previous/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>Next student/);
  assert.match(html, /href="\/teacher\/assignments\/a1\?classroomId=c1"/);
  const text = textOf(draw({ ...report, earlierAttempts: [{ attemptId: "earlier", takenAt: report.attempt.startedAt, score: 2.5 }] }));
  assert.match(text, /Earlier interviews .* 2\.5/);
  assert.match(text, /Marks in this course/);
});

test("a topic the student understood stays short, with its questions one click away", () => {
  const [first] = report.topics;
  const html = draw({ ...report, topics: [{ ...first, verdict: "understood", finding: null, evidenceLine: "Explained it with an example.", steps: [{ ...first.steps[0], showsCorrection: true }] }] });
  assert.match(html, /Explained it with an example\..*?<details[^>]*><summary[^>]*>See the questions and answers<\/summary>/);
  assert.match(textOf(html), /Hamza , corrected it themselves/);
  assert.equal(html.match(/Explained it with/g)?.length, 1);
});

test("marking, a failed marking, an empty interview and a failed request each say what happens next", () => {
  const during = (markingStatus: Report["attempt"]["markingStatus"]) => textOf(draw({ ...report, aiScore: null, teacherScore: null, needsReview: false, topics: [], attempt: { ...report.attempt, markingStatus } }));
  assert.match(during("marking"), /Marking this interview\. It takes about a minute\..*Marking…/);
  assert.match(during("marking_failed"), /could not be marked.*Mark again.*No mark yet/);
  assert.match(textOf(draw({ ...report, transcript: [], topics: [] })), /Nothing was recorded/);
  assert.match(textOf(draw(new Error("Connection lost"))), /Student report.*Connection lost.*Try again/);
});

test("a changed mark keeps the examiner's mark and the reason in view, and saving sends both fields", async t => {
  const requests: { url: string; body: SetScoreBody }[] = [];
  t.mock.method(supabase.auth, "getSession", async () => ({ data: { session: { access_token: "test-token" } } }));
  t.mock.method(axios, "post", async (url: string, body: SetScoreBody) => { requests.push({ url, body }); return { data: {} }; });
  let saved: Report = report;
  let closed = false;
  const client = new QueryClient();
  const options = scoreOverrideMutation("at1", async change => { saved = { ...saved, ...change }; }, () => { closed = true; });
  await client.getMutationCache().build(client, options).execute({ score: 4.5, reason: "Read from notes." });
  assert.deepEqual(requests.map(({ url, body }) => [url.slice(url.indexOf("/viva-attempts")), body]), [["/viva-attempts/at1/score", { score: 4.5, reason: "Read from notes." }]]);
  assert.equal(closed, true);
  assert.match(textOf(draw(saved)), /4\.5 \/ 10 You changed this mark from 6\.5\. “Read from notes\.”/);
});

const topics = (guide: TopicGuideView | Error) => renderPage({
  path: vivaPaths.topics, at: vivaRoutes.topics("a1", search), element: <Topics />, data: [[vivaKeys.topics("a1"), guide], [vivaKeys.class("a1"), classView]],
});

test("the topics page lists core topics first, with their source and what the examiner listens for", () => {
  const html = topics(topicGuide);
  assert.deepEqual([...html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map(([, name]) => textOf(name)), [
    "1. Deletion with tombstones", "2. Load factor and resizing", "3. Chaining vs open addressing", "4. Hash functions", "5. Primary clustering",
  ]);
  const text = textOf(html);
  assert.match(text, /5 topics from A3_hash_tables\.pdf.*Section 3, page 4 A student should be able to explain .*Mistakes the examiner listens for Deleting just sets the slot to empty First question/);
  assert.match(text, /Asked if there is time/);
});

test("several first questions are all listed, and a failed request offers another try", () => {
  const [first, ...rest] = topicGuide.topics;
  const text = textOf(topics({ ...topicGuide, topics: [{ ...first, openingQuestion: "One?", otherOpeners: [{ text: "Two?" }] } as unknown as typeof first, ...rest] }));
  assert.match(text, /Each student gets one of these One\? Two\?/);
  assert.match(textOf(topics(new Error("Connection lost"))), /Connection lost.*Try again/);
});
