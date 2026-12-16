import assert from "node:assert/strict";
import test from "node:test";
import { barHeights, labelledBar, markPoints, markY, share, shortLabel, shownLabels, trendPoints, trendY } from "../src/lib/chartModel.ts";

const box = { width: 400, height: 220, left: 30, right: 30, top: 10, bottom: 30 };

test("bars are in proportion and days without interviews stay at zero", () => {
  assert.deepEqual(barHeights([0, 5, 10], 80), [0, 40, 80]);
  assert.deepEqual(barHeights([0, 0, 0]), [0, 0, 0]);
  assert.deepEqual(barHeights([]), []);
});

test("only the tallest bar is labelled, the latest on a tie, and none when all are zero", () => {
  assert.equal(labelledBar([1, 4, 2, 4, 0]), 3);
  assert.equal(labelledBar([0, 0]), -1);
  assert.equal(labelledBar([]), -1);
});

test("a share is whole percent and nobody asked is zero", () => {
  assert.equal(share(1, 3), 33);
  assert.equal(share(0, 0), 0);
});

test("marks sit on the full 0 to 10 scale and the quartile band keeps its order", () => {
  assert.equal(markY(10, box), 10);
  assert.equal(markY(0, box), 190);
  assert.ok(markY(7.5, box) < markY(6, box) && markY(6, box) < markY(4.5, box));
  assert.deepEqual(markPoints([5, 5], box), [{ x: 30, y: 100 }, { x: 370, y: 100 }]);
});

test("one mark sits in the middle of the line chart, at the end of a trend, and no marks draw nothing", () => {
  assert.deepEqual(markPoints([5], box), [{ x: 200, y: 100 }]);
  assert.equal(trendPoints([5], 120, 30)[0].x, 114);
  assert.deepEqual(markPoints([], box), []);
  assert.deepEqual(trendPoints([], 120, 30), []);
});

test("a very low mark stays inside the small trend line", () => {
  assert.equal(trendY(0, 30), trendY(2, 30));
  assert.equal(trendY(0, 30), 24);
  assert.equal(trendY(10, 30), 6);
});

test("labels that do not fit are dropped and the last one always stays", () => {
  assert.deepEqual(shownLabels(5, 800), [true, true, true, true, true]);
  assert.deepEqual(shownLabels(5, 260), [true, false, true, false, true]);
  assert.equal(shownLabels(12, 100).at(-1), true);
});

test("a long name is cut at a word and never ends on a joining word", () => {
  assert.equal(shortLabel("Linked lists"), "Linked lists");
  assert.equal(shortLabel("Arrays and complexity"), "Arrays");
  assert.equal(shortLabel("Hash tables and collision resolution"), "Hash tables");
  assert.equal(shortLabel("Stacks and queues"), "Stacks");
  assert.equal(shortLabel("Internationalisation"), "Internationa…");
  assert.equal(shortLabel("𐐀".repeat(20)), `${"𐐀".repeat(12)}…`);
});
