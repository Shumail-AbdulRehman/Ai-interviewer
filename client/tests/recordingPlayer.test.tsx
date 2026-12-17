import assert from "node:assert/strict";
import test from "node:test";
import { recording, report } from "../e2e/fixtures/vivaData";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { vivaPaths, vivaRoutes } from "@/lib/vivaRoutes";
import type { InterviewRecording, StudentReport as Report } from "@/lib/vivaTypes";
import StudentReport from "@/pages/teacher/StudentReport";
import { renderPage, textOf } from "./support/render";

const { id } = report.attempt;
const draw = (audio?: InterviewRecording | Error, data: Report = report) => renderPage({
  path: vivaPaths.report, at: vivaRoutes.report(id), element: <StudentReport />,
  data: [[vivaKeys.report(id), data], ...audio ? [[vivaKeys.recording(id), audio] as const] : []],
});

test("a recorded interview has a bar with every control named, and says when the audio is deleted", () => {
  const html = draw(recording);
  const bar = html.match(/<div class="rec" role="group" aria-label="Interview recording">.*?<\/select>/)?.[0] ?? "";
  for (const name of ["Back 10 seconds", "Forward 10 seconds", "Position", "Speed"]) assert.match(bar, new RegExp(`aria-label="${name}"`));
  assert.match(bar, /aria-valuetext="0:00 of 0:24"/);
  assert.match(textOf(html), /The audio is deleted on 17 Mar 2027\. The transcript stays\./);
});

test("only lines that have sound get a play button", () => {
  const names = [...draw(recording).matchAll(/class="hear" aria-label="([^"]+)"/g)].map(([, name]) => name);
  assert.deepEqual(names, ["Play Examiner, line 1", "Play Hamza, line 2", "Play Examiner, line 3", "Play Hamza, line 4"]);
});

test("without audio the report looks as it did before", () => {
  for (const html of [draw(), draw({ pieces: [], deletedOn: null })]) assert.doesNotMatch(html, /class="(rec|hear)"|The audio/);
});

test("audio that could not be loaded is said, and the transcript stays", () => {
  const html = draw(new Error("offline"));
  assert.match(textOf(html), /The audio could not be loaded.*Try again/);
  assert.match(html, /class="script"/);
});
