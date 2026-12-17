import assert from "node:assert/strict";
import { test } from "node:test";
import { createPreparedQuestions } from "../src/viva/live/preparedQuestions.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const topics = buildTopicGuide().topics.map(topic => ({
  ...topic,
  openerEnglish: `What is the main idea of ${topic.name}?`,
  otherOpeners: [
    { text: "Aap dost ko kya batayenge?", english: "What would you tell a friend?" },
    { text: "Aap yahan kya faisla karenge?", english: "What would you decide here?" },
  ],
}));
const [topic] = topics;
const questions = (seed: string, hasClip: (key: string) => boolean = () => true) =>
  createPreparedQuestions({ hasClip, speechScript: "roman", variety: { seed, round: 0 } });

test("students are spread over all first questions, and each keeps the same one after a reconnect", () => {
  const counts = new Map<string, number>();
  for (let student = 0; student < 300; student++) {
    const { text, clipKey } = questions(`attempt-${student}`).opener(topic, "en")!;
    assert.deepEqual(questions(`attempt-${student}`).opener(topic, "en"), { text, clipKey });
    counts.set(clipKey, (counts.get(clipKey) ?? 0) + 1);
  }
  assert.deepEqual([...counts.keys()].sort(), ["", ":1", ":2"].map(version => `topic_opener_en:${topic.id}${version}`));
  for (const count of counts.values()) assert(count > 70 && count < 130, `${count} of 300`);
});

test("the draw is separate for each topic, and the same version is used in both languages", () => {
  const version = (key: string, id: string) => key.split(`:${id}`)[1];
  const sets = new Set(Array.from({ length: 50 }, (_, student) => topics.map(({ id }, index) => {
    const prepared = questions(`attempt-${student}`);
    const english = version(prepared.opener(topics[index], "en")!.clipKey, id);
    assert.equal(version(prepared.opener(topics[index], "ur")!.clipKey, id), english);
    return english;
  }).join()));
  assert(sets.size > 20, `${sets.size} different sets for 50 students`);
});

test("a version without a recording is never asked, and every version can be found again", () => {
  const original = `topic_opener_en:${topic.id}`;
  for (let student = 0; student < 20; student++) {
    assert.equal(questions(`attempt-${student}`, key => key === original).opener(topic, "en")?.clipKey, original);
  }
  const known = questions("any").all(topic).map(({ clipKey }) => clipKey);
  for (const version of ["", ":1", ":2"]) assert(known.includes(original + version));
});

test("an assignment from before keeps its one first question", () => {
  const { otherOpeners: _, ...older } = topic;
  for (let student = 0; student < 20; student++) assert.equal(questions(`attempt-${student}`).opener(older, "en")?.text, topic.openerEnglish);
});
