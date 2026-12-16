import assert from "node:assert/strict";
import { test } from "node:test";
import type { CoverageStatus } from "../src/viva/contracts/coverage.js";
import {
  applyUpdates, openTargets, recordAsked, recordDontKnow, startTopic, summarizeTopic, topicOutcome, weakTopics, type TopicRecord,
} from "../src/viva/live/coverage.js";
import { buildTopicGuide } from "./vivaFixtures.js";

const [topic] = buildTopicGuide().topics; // empty-slot, tombstone-rules, predict-search
const [a, b, c] = topic.understandingPoints.map(point => point.id);
const start = startTopic(topic);

/** Ask about the best open point and apply the answer. */
function followUp(record: TopicRecord, updates: Record<string, CoverageStatus>) {
  const target = openTargets(record)[0];
  const asked = recordAsked(record, target);
  return { target, record: applyUpdates(asked, Object.entries(updates).map(([id, status]) => ({ id, status })), true) };
}

test("every point starts as none and targets follow the guide", () => {
  assert.deepEqual(Object.values(start.points), Array(3).fill({ status: "none", note: "", asked: 0 }));
  assert.deepEqual(openTargets(start), [a, b, c]);
  assert.equal(topicOutcome(start), undefined);
});

test("a strong student is finished once every point is met", () => {
  const record = applyUpdates(start, [{ id: a, status: "met", note: "search stops early" }, { id: b, status: "met" }, { id: c, status: "met" }], false);
  assert.equal(topicOutcome(record), "covered");
  assert.deepEqual(openTargets(record), []);
});

test("a half answer is followed up on the missing part, and the topic is kept for a return visit", () => {
  let record = applyUpdates(start, [{ id: a, status: "met" }, { id: b, status: "partly", note: "it stays marked" }], false);
  let target: string;
  ({ target, record } = followUp(record, {}));
  assert.equal(target, b);
  ({ target, record } = followUp(record, {}));
  assert.equal(target, c);
  assert.equal(topicOutcome(record), "plateau");
  assert.deepEqual(weakTopics({ t: record }, ["t"]), ["t"]);
});

test("a point that is moving forward stays the target", () => {
  let record = applyUpdates(start, [{ id: a, status: "met" }], false);
  ({ record } = followUp(record, { [b]: "partly" }));
  assert.deepEqual(openTargets(record), [b, c]);
});

test("a wrong claim comes first and can be corrected", () => {
  let record = applyUpdates(start, [{ id: a, status: "partly" }, { id: c, status: "contradicted" }], false);
  assert.deepEqual(openTargets(record), [c, a, b]);
  ({ record } = followUp(record, { [c]: "met" }));
  assert.equal(record.points[c].status, "met");
});

test("a met point only drops when the student contradicts it", () => {
  const met = applyUpdates(start, [{ id: a, status: "met" }], false);
  for (const status of ["none", "partly"] as const) assert.equal(applyUpdates(met, [{ id: a, status }], true).points[a].status, "met");
  assert.equal(applyUpdates(met, [{ id: a, status: "contradicted" }], true).points[a].status, "contradicted");
});

test("a stuck student is moved on and not brought back", () => {
  const record = recordDontKnow(recordDontKnow(applyUpdates(start, [{ id: a, status: "partly" }], false)));
  assert.equal(topicOutcome(record), "stuck");
  assert.deepEqual(weakTopics({ t: record }, ["t"]), []);
});

test("a rambling student gets one question on every point, never more than two on any, and then a plateau", () => {
  let record = applyUpdates(start, [], false);
  const asked: string[] = [];
  while (!topicOutcome(record)) {
    const next = followUp(record, {});
    asked.push(next.target);
    record = next.record;
    assert.ok(asked.length < 10);
  }
  assert.deepEqual(asked, [a, b, c]);
  for (let again = 0; again < 5; again++) {
    const [target] = openTargets(record);
    if (target) record = recordAsked(record, target);
  }
  assert.ok(Object.values(record.points).every(point => point.asked === 2));
  assert.deepEqual(openTargets(record), []);
});

test("topics come back weakest first, and the summary uses the student's words", () => {
  const partly = applyUpdates(start, [{ id: a, status: "partly", note: "it stays marked" }], false);
  const wrong = applyUpdates(start, [{ id: a, status: "contradicted", note: "just empty it" }], false);
  assert.deepEqual(weakTopics({ first: partly, second: wrong, third: start }, ["first", "second", "third"]), ["second", "first"]);
  assert.equal(summarizeTopic(topic, wrong), 'Deletion with tombstones: mixed up "just empty it"');
  assert.equal(summarizeTopic(topic, start), undefined);
});

test("an unknown point is ignored", () => {
  assert.deepEqual(applyUpdates(start, [{ id: "other", status: "met" }], false).points, start.points);
  assert.equal(recordAsked(start, "other"), start);
});
