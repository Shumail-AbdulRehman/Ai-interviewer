import assert from "node:assert/strict";
import test from "node:test";
import { canReuse } from "../src/viva/live/speculativeJudge.js";

test("an early reply is kept when the final answer only adds a word or two", () => {
  assert.equal(canReuse("Slot empty", "slot empty."), true);
  assert.equal(canReuse("Slot empty", "slot empty, after delete."), true);
});

test("an early reply is dropped when the final answer corrects, replaces or adds more", () => {
  for (const addition of ["nahi, actually", "not", "I mean", "مطلب", "after deleting key A"]) {
    assert.equal(canReuse("slot empty", `slot empty ${addition}`), false, addition);
  }
  assert.equal(canReuse("search stops at a tombstone", "search stops at an empty slot"), false);
  assert.equal(canReuse("slot empty after delete", "slot empty"), false);
});
