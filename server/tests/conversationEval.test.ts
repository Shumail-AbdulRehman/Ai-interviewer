import assert from "node:assert/strict";
import test from "node:test";
import type { ResponseStreamEvent } from "openai/resources/responses/responses";
import {
  checkConversation, loadFixture, renderReport, runConversations, score, scoreSpeech,
  type CheckName, type Conversation, type Line, type SpeechResult,
} from "../scripts/conversationEval.js";
import { speaksLanguage } from "../src/viva/live/examinerPrompt.js";
import { createExaminerTurn } from "../src/viva/live/examinerTurn.js";

const fixture = await loadFixture();
const replies = new Map(fixture.students.flatMap(student =>
  [...Object.values(student.opening), ...Object.values(student.points).flat(), ...student.otherwise].map(reply => [reply.text, reply.shows ?? {}])));

type ModelInput = { points: { id: string; idea: string; status: string }[]; targets: string[]; mayFollowUp: boolean; latestAnswer: string };

/** A model that reads the fixture's notes about each reply, streamed through the real parser. */
function scriptedExaminer(behave: (input: ModelInput, updates: { id: string; status: string }[]) => "ask" | "leave" | "fail") {
  let count = 0;
  return createExaminerTurn({
    model: "scripted", slowMs: 1_000, timeoutMs: 2_000, now: () => new Date(),
    ai: { responses: { async create(params) {
      const input: ModelInput = JSON.parse(params.input as string);
      const shows = replies.get(input.latestAnswer) ?? {};
      const alias = new Map(fixture.guide.topics.flatMap(topic => topic.understandingPoints).map(point => [point.text, point.id]));
      const updates = input.points.flatMap(point => {
        const status = shows[alias.get(point.idea)!];
        return status && status !== point.status ? [{ id: point.id, status }] : [];
      });
      const choice = behave(input, updates);
      if (choice === "fail") throw new Error("down");
      const open = input.targets.filter(id => updates.find(update => update.id === id)?.status !== "met");
      const words = input.latestAnswer.split(/\s+/u).filter(word => /^\p{L}{5,}$/u.test(word)).slice(0, 2).join(" ") || "that";
      const ask = choice === "ask" && input.mayFollowUp && open.length > 0;
      const decision = { intent: "answer", verdict: "partly", move: ask ? "target_gap" : "next_topic", target: ask ? open[0] : "", gap: "" };
      const line = ask ? `${["You said", "Okay, so", "Hmm,"][count % 3]} ${words}. What would happen in example ${++count}?` : "";
      const text = `${JSON.stringify(decision)}\n${line}\n${JSON.stringify(updates)}`;
      return (async function* () {
        yield { type: "response.output_text.delta", delta: text } as ResponseStreamEvent;
        yield { type: "response.completed" } as ResponseStreamEvent;
      })();
    } } },
  });
}

test("all eight students have a full interview and a careful examiner passes every check", { timeout: 60_000 }, async () => {
  const result = await runConversations(fixture, scriptedExaminer(() => "ask"), 200);
  assert.equal(result.students.length, 8);
  for (const { student, conversation, checks } of result.students) {
    assert.equal(conversation?.problem, undefined, student.id);
    assert.equal(conversation?.ended, "completed", student.id);
    assert.deepEqual(checks.filter(check => check.failure), [], student.id);
  }
  assert.equal(score(result).ok, true);
  const report = renderReport(fixture, result, undefined, { date: "2026-12-14", model: "scripted" });
  assert.match(report, /\*\*PASS\*\*/);
  for (const { id } of fixture.students) assert.match(report, new RegExp(`### ${id}\\n`));
});

test("every prepared question in the fixture can be spoken", () => {
  for (const topic of fixture.guide.topics) {
    for (const text of [topic.openerEnglish, topic.easierQuestionEnglish, ...topic.understandingPoints.map(point => point.followUpEnglish)]) {
      assert(speaksLanguage(text, "en", "roman"), text);
    }
  }
});

test("a model that wants to move on too early is kept on the topic with prepared follow-ups", { timeout: 60_000 }, async () => {
  const result = await runConversations(fixture, scriptedExaminer(() => "leave"), 200);
  for (const { student, conversation, checks } of result.students) {
    assert.equal(checks.find(check => check.name === "weak points")?.failure, undefined, student.id);
    assert(!conversation!.lines.some(line => line.speaker === "examiner" && line.source === "live"));
  }
});

test("a model that is down fails the run and the report says why", { timeout: 60_000 }, async () => {
  const result = await runConversations(fixture, scriptedExaminer(() => "fail"), 200);
  assert.equal(score(result).ok, false);
  for (const { student, checks } of result.students) assert.match(checks[0].failure ?? "", /because of a failure/, student.id);
  assert.match(renderReport(fixture, result, undefined, { date: "2026-12-14", model: "scripted" }), /\*\*strong, reach:\*\*/);
});

test("the limit on model calls stops the run and is reported", { timeout: 60_000 }, async () => {
  const result = await runConversations(fixture, scriptedExaminer(() => "ask"), 5);
  assert.equal(result.calls, 5);
  assert(result.students.slice(1).every(entry => entry.skipped));
  assert.equal(score(result).ok, false);
});

test("each kind of bad examiner fails its own check", () => {
  const find = (id: string) => fixture.students.find(student => student.id === id)!;
  const ask = (text: string, topicId = "deletion", more: Partial<Extract<Line, { speaker: "examiner" }>> = {}): Line =>
    ({ speaker: "examiner", text, topicId, source: "live", target: "d-search", revisit: false, ...more });
  const say = (text: string, topicId = "deletion", more = {}): Line => ({ speaker: "student", text, topicId, verdict: "partly", ...more });
  const open = (topicId: string): Line => ask(fixture.guide.topics.find(topic => topic.id === topicId)!.openerEnglish, topicId, { source: "opener", target: undefined });
  const good: Line[] = [
    open("deletion"), say("You put something special in the slot."), ask("You said something special. What does it do for a search?"), say("It helps."),
    open("resizing"), say("Copy everything.", "resizing"), ask("You said copy everything. Where does each one go?", "resizing", { target: "l-rehash" }), say("Somewhere.", "resizing"),
    open("collisions"), say("Both are kept.", "collisions"), ask("You said both are kept. Why did they meet there?", "collisions", { target: "c-why" }), say("Chance.", "collisions"),
  ];
  const run = (lines: Line[], more: Partial<Conversation> = {}, id = "half-answers") =>
    checkConversation(fixture, find(id), { lines, ended: "completed", elapsedSec: 300, targetSec: 480, ...more }).filter(check => check.failure).map(check => check.name);
  assert.deepEqual(run(good), []);

  const cases: [CheckName, string[]][] = [
    ["reach", run(good.slice(0, 8).concat(ask("You said both are kept. Why did they meet there?", "deletion", { target: "c-why" })))],
    ["neutral", run([...good, ask("Great point about the special slot, what happens next?")])],
    ["neutral", run([...good, ask("You said special slot, which is wrong. What happens next?")])],
    ["no hints", run([...good, ask("You said special slot. Does a tombstone help there?")])],
    ["no repeats", run([...good, ask("You said something special. What does it do for a search?")])],
    ["listening", run(good.map(line => line.speaker === "examiner" && line.source === "live" ? { ...line, text: `Could you elaborate on number ${line.topicId}?` } : line))],
    ["revisit", run(good, {}, "confidently-wrong")],
    ["kindness", run(good, {}, "stuck")],
  ];
  for (const [name, failed] of cases) assert(failed.includes(name), `${name} was not caught: ${failed}`);
  // A clue the student gave first is not a hint, and there may be no time to come back.
  assert.deepEqual(run([...good, say("I mean a tombstone."), ask("You said tombstone. What does insert do there?")]), []);
  assert(!run(good, { elapsedSec: 500 }, "confidently-wrong").includes("revisit"));
  assert(run(good, { problem: "The examiner did not reply." }).includes("reach"));
});

test("the speech score counts answers cut off, late replies and failures", () => {
  const trial = (replyMs?: number, finished = true) => ({ sample: { file: "a.wav", language: "english" as const, finished }, replyMs });
  const result = (trials: SpeechResult["trials"]): SpeechResult => ({ source: "synthetic", trials, audioMinutes: 1, skipped: [] });
  assert.equal(scoreSpeech(result([trial(1_200), trial(1_400), trial(3_500, false)])).ok, true);
  assert.deepEqual((({ cutOff, late, ok }) => ({ cutOff, late, ok }))(scoreSpeech(result([trial(1_200), trial(-800), trial(3_200)]))), { cutOff: 1, late: 1, ok: false });
  assert.equal(scoreSpeech(result([trial(1_200), trial()])).failed, 1);
  assert.equal(scoreSpeech(result([trial(1_200), trial()])).ok, false);
});
