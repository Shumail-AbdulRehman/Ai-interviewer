import assert from "node:assert/strict";
import test from "node:test";
import { orderTopics, topicSourceLabel } from "../src/lib/topicsModel.ts";

test("orders core topics first and preserves each group's guide order", () => {
  const topics = [
    { id: "extra-2", kind: "extra" },
    { id: "core-2", kind: "core" },
    { id: "extra-1", kind: "extra" },
    { id: "core-1", kind: "core" },
  ] as const;

  assert.deepEqual(orderTopics(topics).map(topic => topic.id), ["core-2", "core-1", "extra-2", "extra-1"]);
  assert.deepEqual(topics.map(topic => topic.id), ["extra-2", "core-2", "extra-1", "core-1"]);
});

test("formats a section number and page as a single source label", () => {
  assert.equal(topicSourceLabel({ section: "3.2", page: 4 }), "Section 3.2, page 4");
  assert.equal(topicSourceLabel({ section: "Section 3.2", page: 4 }), "Section 3.2, page 4");
});

test("formats a page-only source", () => {
  assert.equal(topicSourceLabel({ page: 4 }), "Page 4");
  assert.equal(topicSourceLabel({ section: " ", page: 4 }), "Page 4");
});

test("keeps the PDF extractor's page-only label from repeating the page", () => {
  assert.equal(topicSourceLabel({ section: "Page 4", page: 4 }), "Page 4");
});

test("preserves a named heading from the PDF", () => {
  assert.equal(topicSourceLabel({ section: "Chapter 3: Hash tables", page: 4 }), "Chapter 3: Hash tables, page 4");
});
