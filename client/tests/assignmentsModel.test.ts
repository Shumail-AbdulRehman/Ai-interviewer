import assert from "node:assert/strict";
import test from "node:test";
import { assignmentFilterOptions, assignmentState, shownAssignments } from "../src/lib/assignmentsModel.ts";
import { assignment } from "./support/courses.ts";

const list = [assignment("Trees"), assignment("Binary trees", { state: "finished" }), assignment("Lists", { state: "preparing" }), assignment("Heaps", { state: "failed" })];

test("filters count every assignment once", () => {
  assert.deepEqual(assignmentFilterOptions(list).map(({ label, count }) => [label, count]), [["All", 4], ["Open", 2], ["Closed", 2]]);
});

test("search ignores case and spaces and works together with the filter", () => {
  const titles = (...args: [Parameters<typeof shownAssignments>[1], string]) => shownAssignments(list, ...args).map(({ title }) => title);
  assert.deepEqual(titles("all", "  TREE "), ["Trees", "Binary trees"]);
  assert.deepEqual(titles("open", "tree"), ["Trees"]);
  assert.deepEqual(titles("closed", ""), ["Binary trees", "Heaps"]);
  assert.deepEqual(titles("open", "graph"), []);
});

test("each state has a plain word and only a running window is live", () => {
  assert.deepEqual((["preparing", "scheduled", "open", "running", "finished", "failed"] as const).map(state => Object.values(assignmentState({ state }))), [
    ["Preparing", false], ["Scheduled", false], ["Open", true], ["Open", true], ["Closed", false], ["Not prepared", false],
  ]);
});
