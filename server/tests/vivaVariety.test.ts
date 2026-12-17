import assert from "node:assert/strict";
import { test } from "node:test";
import { createPreparedQuestions } from "../src/viva/live/preparedQuestions.js";
import { angleFor, openerIndex, sceneFor, topicOrder } from "../src/viva/live/variety.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const guide = buildTopicGuide();
const students = Array.from({ length: 1_000 }, (_, index) => ({ seed: `student-${index}`, round: 0 }));
function evenly(values: string[], kinds: number) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  assert.equal(counts.size, kinds);
  for (const [value, count] of counts) assert(count < 1.5 * values.length / kinds, `${value}: ${count} of ${values.length}`);
}

test("every student gets all topics, core ones first, in an order of their own that never changes", () => {
  const cores = guide.topics.filter(topic => topic.kind === "core").map(topic => topic.id);
  for (const student of students.slice(0, 50)) {
    const order = topicOrder(guide, student);
    assert.deepEqual(topicOrder(guide, { ...student, round: 3 }), order);
    assert.deepEqual(new Set(order.slice(0, cores.length)), new Set(cores));
    assert.equal(order.length, guide.topics.length);
  }
  evenly(students.map(student => topicOrder(guide, student)[0]), cores.length);
});

test("first questions are spread evenly, and a retake starts with another one", () => {
  evenly(students.map(student => String(openerIndex(student, "topic", 5))), 5);
  for (const student of students.slice(0, 50)) {
    const seen = new Set([0, 1, 2, 3, 4].map(round => openerIndex({ ...student, round }, "topic", 5)));
    assert.equal(seen.size, 5);
  }
});

test("the kind of follow-up changes with every question and covers all kinds", () => {
  for (const student of students.slice(0, 50)) {
    const angles = Array.from({ length: 10 }, (_, asked) => angleFor(student, "topic", asked));
    assert.equal(new Set(angles.slice(0, 5)).size, 5);
    angles.slice(1).forEach((angle, index) => assert.notEqual(angle, angles[index]));
  }
  evenly(students.map(student => angleFor(student, "topic", 1)), 5);
});

test("each topic has one everyday place for a student, and students differ", () => {
  assert.equal(sceneFor(students[0], "a"), sceneFor(students[0], "a"));
  evenly(students.map(student => sceneFor(student, "topic")), 12);
});

test("a first question that asks two things is only used when there is no other", () => {
  const [topic] = guide.topics;
  const double = "What is a tombstone, and how does it help a search?";
  const opener = (older: typeof topic, seed: string) =>
    createPreparedQuestions({ hasClip: () => true, speechScript: "roman", variety: { seed, round: 0 } }).opener(older, "en")?.text;
  const mixed = { ...topic, openerEnglish: double, otherOpeners: [{ text: "Tombstone kya hai?", english: "What is a tombstone?" }] };
  for (let student = 0; student < 20; student++) {
    assert.equal(opener(mixed, `s${student}`), "What is a tombstone?");
    assert.equal(opener({ ...mixed, otherOpeners: [] }, `s${student}`), double);
  }
});
