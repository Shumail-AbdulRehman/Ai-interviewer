import assert from "node:assert/strict";
import test from "node:test";
import { transcriptParts } from "../src/lib/transcriptModel.ts";
import type { StudentReport } from "../src/lib/vivaTypes.ts";

type Topic = StudentReport["topics"][number];
const at = (seconds: number) => new Date(Date.UTC(2026, 11, 15, 10, 0, seconds)).toISOString();
const said = (sequence: number, speaker: "examiner" | "student", text: string, seconds: number, displayText: string | null = null): StudentReport["transcript"][number] =>
  ({ sequence, speaker, text, displayText, createdAt: at(seconds) });
const topic = (id: string, verdict: Topic["verdict"], steps: Partial<Topic["steps"][number]>[]) => ({
  id, name: id, verdict, finding: null, evidenceLine: null, whatsWrong: null, correctIdea: null,
  steps: steps.map(step => ({ kind: "Opening question", question: "", answer: null, highlights: [], broke: false, ...step })),
}) as unknown as Topic;

const transcript = [
  said(4, "student", "It stops. It stops at the empty slot", 75),
  said(1, "examiner", "Hello", 0), said(2, "examiner", "What does delete do?", 5), said(3, "examiner", "Take your time", 20),
  said(5, "examiner", "When do you resize?", 90), said(6, "student", "raw words", 100, "جب load زیادہ ہو"),
];
const topics = [
  topic("Deletion", "not", [{ questionSequence: 2, answerSequence: 4, answer: "It stops at the empty slot", highlights: [{ start: 16, end: 26, tone: "wrong" }] }]),
  topic("Resizing", "understood", [{ questionSequence: 5, answerSequence: 6 }]), topic("Never asked", "not_asked", []),
];

test("turns are in order with the time since the start, and topics divide them where they open", () => {
  const parts = transcriptParts({ transcript, topics });
  assert.deepEqual(parts.map(part => [part.topic?.name ?? null, part.turns.map(turn => [turn.sequence, turn.elapsed, turn.newSpeaker])]), [
    [null, [[1, "0:00", true]]],
    ["Deletion", [[2, "0:05", true], [3, "0:20", false], [4, "1:15", true]]],
    ["Resizing", [[5, "1:30", true], [6, "1:40", true]]],
  ]);
  assert.equal(parts[1].topic?.verdict, "not");
});

test("the report's highlights land on the same words inside a longer answer", () => {
  const [, deletion] = transcriptParts({ transcript, topics });
  assert.deepEqual(deletion.turns[2].runs.map(({ text, tone }) => [text, tone]), [["It stops. It stops at the ", "plain"], ["empty slot", "wrong"]]);
});

test("the polished text is shown, with Urdu parts marked and nothing lost", () => {
  const { runs } = transcriptParts({ transcript, topics })[2].turns[1];
  assert.deepEqual(runs.map(({ text, urdu }) => [text, urdu]), [["جب", true], [" load ", false], ["زیادہ ہو", true]]);
});

test("search keeps matching messages under their topic, marks each hit and can cross a highlight", () => {
  const parts = transcriptParts({ transcript, topics }, "  THE EMPTY ");
  assert.deepEqual(parts.map(part => [part.topic?.name, part.turns.map(({ sequence }) => sequence)]), [["Deletion", [4]]]);
  assert.deepEqual(parts[0].turns[0].runs.map(({ text, tone, hit }) => [text, tone, hit]), [
    ["It stops. It stops at ", "plain", false], ["the ", "plain", true], ["empty", "wrong", true], [" slot", "wrong", false],
  ]);
  assert.equal(transcriptParts({ transcript, topics }, "stops")[0].turns[0].runs.filter(({ hit }) => hit).length, 2);
  assert.deepEqual(transcriptParts({ transcript, topics }, "graph"), []);
});

test("an interview without a word, or without topics, still works", () => {
  assert.deepEqual(transcriptParts({ transcript: [], topics }), []);
  const parts = transcriptParts({ transcript, topics: [] });
  assert.equal(parts.length, 1);
  assert.equal(parts[0].turns.length, 6);
});
