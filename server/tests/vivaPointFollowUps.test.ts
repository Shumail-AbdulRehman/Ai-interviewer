import assert from "node:assert/strict";
import { test } from "node:test";
import { phraseText, phraseVariants } from "../src/viva/audio/phrases.js";
import { topicGuideSchema, type TopicGuide } from "../src/viva/contracts/topicGuide.js";
import { generateTopicGuide } from "../src/viva/guide/generateTopicGuide.js";
import { revealsPoint } from "../src/viva/live/hints.js";
import { buildTopicGuide, withFollowUps } from "./vivaFixtures.js";

function fullGuide() {
  const guide = withFollowUps(buildTopicGuide());
  return {
    topics: guide.topics.map(topic => ({
      ...topic,
      easierQuestion: "Hash table mein key kahan jati hai?",
      openerEnglish: "How does a hash table store a key?",
      easierQuestionEnglish: "What is one use of a hash table?",
      otherOpeners: [
        { text: "Dost ko hash table ke baare mein kya batayenge?", english: "What would you tell a friend about a hash table?" },
        { text: "Hash table kab use karenge?", english: "When would you use a hash table?" },
        { text: "Hash table bhar jaye to kya hoga?", english: "If a hash table gets full, what happens?" },
        { text: "List ki jagah hash table kyun lenge?", english: "Why would you pick a hash table over a list?" },
      ],
    })),
  };
}

function generator(...guides: unknown[]) {
  let calls = 0;
  const generate = generateTopicGuide({
    model: "test", speechScript: "roman",
    ai: { responses: { async create() { return { output_text: JSON.stringify(guides[calls++]) }; } } },
  });
  const sections = fullGuide().topics.map(topic => ({ ...topic.source, text: topic.modelExplanation }));
  return {
    calls: () => calls,
    run: () => generate({ title: "Hash tables", minDurationMinutes: 5, maxDurationMinutes: 12, sections, truncated: false }),
  };
}

const points = (guide: TopicGuide) => guide.topics.flatMap(topic => topic.understandingPoints);

test("every point in a new guide keeps its follow-up in both languages", async () => {
  const made = generator(fullGuide());
  const { guide } = await made.run();
  assert.equal(made.calls(), 1);
  assert.ok(points(guide).every(point => point.followUp && point.followUpEnglish));
});

test("a guide saved before follow-ups still parses", () => {
  const legacy = buildTopicGuide();
  assert.deepEqual(topicGuideSchema.parse(legacy), legacy);
});

test("one follow-up that gives the point away is dropped without another call, and its point stays", async () => {
  const guide = fullGuide();
  guide.topics[0].understandingPoints[0].followUpEnglish = "Why does emptying a slot break later searches?";
  const made = generator(guide);
  const result = await made.run();
  assert.equal(made.calls(), 1);
  const [point] = result.guide.topics[0].understandingPoints;
  assert.equal(point.followUpEnglish, undefined);
  assert.ok(point.followUp);
  assert.equal(points(result.guide).length, points(guide).length);
});

test("many bad follow-ups are repaired once, and a broken repair keeps the first guide", async () => {
  const bad = fullGuide();
  for (const point of bad.topics.flatMap(topic => topic.understandingPoints)) point.followUpEnglish = "Good, now explain it.";
  const repaired = generator(bad, fullGuide());
  assert.ok(points((await repaired.run()).guide).every(point => point.followUpEnglish));
  assert.equal(repaired.calls(), 2);

  const broken = generator(bad, { topics: [] });
  const { guide } = await broken.run();
  assert.equal(points(guide).length, points(bad).length);
  assert.ok(points(guide).every(point => point.followUp && !point.followUpEnglish));
});

test("the hint check allows the subject of a point but not its wording", () => {
  const point = "The critical path is the longest dependency chain, so delay on a zero-float task can delay the project finish.";
  const known = ["Work breakdown, dependencies, and critical path", "How do the critical path and float affect the schedule?"];
  assert.equal(revealsPoint("What happens to the finish date if a critical path task is late?", point, known), false);
  assert.equal(revealsPoint("Is it the longest chain, so a delay on that task can delay the project finish?", point, known), true);
  // The student already said it, so picking it up is listening rather than hinting.
  assert.equal(revealsPoint("You said longest chain, so why does a delay there move the project finish?", point,
    [...known, "it is the longest chain and a delay moves the project finish task"]), false);
});

test("the new spoken lines exist in each language and gender and never judge the answer", () => {
  for (const family of ["holding", "gentle_prompt", "revisit"] as const) {
    for (const gender of ["neutral", "female", "male"] as const) {
      for (const [language, script] of [["en", "roman"], ["ur", "roman"], ["ur", "urdu"]] as const) {
        const lines = phraseVariants(family, language, script, gender).map(phrase => phraseText(phrase));
        assert.equal(new Set(lines).size, 3);
        for (const line of lines) assert.doesNotMatch(line, /\b(?:good|correct|wrong|incorrect|great|sahi|ghalat)\b|صحیح|غلط/iu);
      }
    }
  }
});
