import assert from "node:assert/strict";
import { test } from "node:test";
import { createPrepareOtherVoice } from "../src/viva/jobs/prepareOtherVoice.js";
import { speechHints } from "../src/viva/live/speechHints.js";
import type { TopicGuide } from "../src/viva/contracts/topicGuide.js";

const topic = (id: string, name: string) => ({
  id, name, kind: "core" as const, source: { section: "1", page: 1 },
  understandingPoints: [1, 2].map(index => ({ id: `${id}-p${index}`, text: "A tombstone keeps the probe chain alive." })),
  reasoningChecks: [], wrongBeliefs: [], probeIdeas: [], modelExplanation: "The tombstone marks a slot.", openingQuestion: "Why?",
});
const guide: TopicGuide = { topics: [topic("a", "Hash tables"), topic("b", "Linear probing"), topic("c", "Load factor")] };

test("assignments get the new voice once, and again when their guide changes", async () => {
  const prepared: string[] = [];
  let phrases = 0;
  let wheres: unknown[] = [];
  const prepare = createPrepareOtherVoice({
    now: () => new Date(0),
    db: { assignment: { async findMany({ where }) { wheres.push(where.NOT); return wheres.length === 1 ? [{ id: "one", guideVersion: 2, topicGuide: guide }] : []; } } },
    async ensureGlobalPhrases() { phrases++; },
    async prepareAssignmentAudio({ assignmentId }) { prepared.push(assignmentId); },
  });
  assert.equal(await prepare(), 1);
  assert.equal(await prepare(), 0);
  assert.deepEqual(prepared, ["one"]);
  assert.equal(phrases, 1);
  assert.deepEqual(wheres, [{ OR: [] }, { OR: [{ id: "one", guideVersion: 2 }] }]);
});

test("the speech service hears about the topics and the words they come back to", () => {
  const { topics, terms } = speechHints(guide);
  assert.deepEqual(topics, ["Hash tables", "Linear probing", "Load factor"]);
  assert.ok(terms.includes("tombstone") && terms.includes("probe"));
  assert.ok(!terms.includes("keeps") || terms.length <= 60);
  assert.ok(!terms.includes("that"));
});
