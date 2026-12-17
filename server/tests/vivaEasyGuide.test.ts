import assert from "node:assert/strict";
import { test } from "node:test";
import { topicGuideSchema } from "../src/viva/contracts/topicGuide.js";
import { generateTopicGuide } from "../src/viva/guide/generateTopicGuide.js";
import { hardWords } from "../src/viva/guide/hardWords.js";
import { buildTopicGuide, withFollowUps } from "./vivaFixtures.js";

const others = [
  { text: "Dost ko hash table ke baare mein kya batayenge?", english: "What would you tell a friend about a hash table?" },
  { text: "Hash table kab use karenge?", english: "When would you use a hash table?" },
  { text: "Hash table bhar jaye to kya hoga?", english: "If a hash table gets full, what happens?" },
  { text: "List ki jagah hash table kyun lenge?", english: "Why would you pick a hash table over a list?" },
];
const full = () => ({ topics: withFollowUps(buildTopicGuide()).topics.map(topic => ({
  ...topic, easierQuestion: "Hash table mein key kahan jati hai?", openerEnglish: "How does a hash table store a key?",
  easierQuestionEnglish: "What is one use of a hash table?", otherOpeners: others.map(other => ({ ...other })),
})) });

async function generate(...guides: unknown[]) {
  const sent: string[] = [];
  const run = generateTopicGuide({ model: "test", speechScript: "roman", ai: { responses: { async create(request) {
    sent.push(String(request.input));
    return { output_text: JSON.stringify(guides[sent.length - 1]) };
  } } } });
  const sections = full().topics.map(topic => ({ ...topic.source, text: topic.modelExplanation }));
  const { guide } = await run({ title: "Hash tables", minDurationMinutes: 5, maxDurationMinutes: 12, sections, truncated: false });
  return { guide, errors: sent.slice(1).map(text => JSON.parse(text).repairErrors as string[]) };
}

test("five good first questions are kept", async () => {
  const { guide, errors } = await generate(full());
  assert.deepEqual(errors, []);
  assert(guide.topics.every(topic => topic.otherOpeners?.length === 4));
});

test("long, double and formal first questions are sent back once with a clear reason", async () => {
  for (const [question, reason] of [
    ["How does a hash table store a key when there are already many other keys in the very same slot?", /at most 16 words/],
    ["What is a hash table, and how does it store a key?", /asks two things/],
    ["How does a hash table facilitate a search?", /"help" instead of "facilitate"/],
  ] as const) {
    const bad = full();
    bad.topics[0].openerEnglish = question;
    const repaired = await generate(bad, full());
    assert.equal(repaired.errors.length, 1, question);
    assert.match(repaired.errors[0][0], reason);
    assert.equal(repaired.guide.topics[0].openerEnglish, "How does a hash table store a key?");
    // Style alone never costs the teacher an assignment.
    const kept = await generate(bad, bad);
    assert.equal(kept.guide.topics.length, 5);
    assert.equal(kept.guide.topics[0].openerEnglish, question);
  }
});

test("another first question with a fault is dropped without a repair", async () => {
  const guide = full();
  guide.topics[0].otherOpeners[0].english = "What is a hash table, and how does it store a key?";
  guide.topics[0].otherOpeners[1].english = "When would you utilise a hash table?";
  const made = await generate(guide);
  assert.deepEqual(made.errors, []);
  assert.deepEqual(made.guide.topics[0].otherOpeners, others.slice(2));
});

test("formal words are found, except in the topic's own name", () => {
  assert.deepEqual(hardWords("How does it influence and modifies a table?"), ["influence"]);
  assert.deepEqual(hardWords("How would you implement it?"), ["implement"]);
  assert.deepEqual(hardWords("Why does load influence speed?", "Social influence"), []);
  assert.deepEqual(hardWords("Why is the table big?"), []);
});

test("guides saved before this still load, with two other first questions or none", () => {
  const older = full();
  older.topics.forEach(topic => { topic.otherOpeners = topic.otherOpeners.slice(0, 2); });
  assert.deepEqual(topicGuideSchema.parse(older), older);
  assert.deepEqual(topicGuideSchema.parse(buildTopicGuide()), buildTopicGuide());
});
