import assert from "node:assert/strict";
import test from "node:test";
import { classSummary, marksCsv } from "../src/lib/classSummary.ts";
import type { ClassView } from "../src/lib/vivaTypes.ts";

type Topic = ClassView["topics"][number];

function topic(name: string, understood: number, partly: number, notUnderstood: number): Topic {
  return { id: name, name, kind: "core", understood, partly, notUnderstood, commonMistake: null };
}

test("the summary uses the server's weakest topic order, its most common mistake, and majority-understood topics", () => {
  const summary = classSummary({
    interviewed: 12,
    topics: [
      { ...topic("Tombstones", 2, 3, 7), commonMistake: { count: 6, text: "Deleting a key empties its slot" } },
      topic("Resizing", 8, 0, 4), topic("Hash functions", 9, 2, 1),
      topic("Clustering", 4, 0, 0),
    ],
  });
  assert.deepEqual(summary, {
    lead: "Most interviewed students understood Resizing and Hash functions.",
    gap: { topic: "Tombstones", detail: "6 students shared this mistake: Deleting a key empties its slot." },
  });
});

test("the summary has a no-marks fallback for both missing and unassessed topics", () => {
  for (const topics of [[], [topic("Hash functions", 0, 0, 0)]]) {
    assert.deepEqual(classSummary({ interviewed: 0, topics }), {
      lead: "No topic marks yet. The class summary will appear after interviews are marked.",
      gap: null,
    });
  }
});

test("the summary has an evenly strong fallback and ignores unassessed topics", () => {
  assert.deepEqual(classSummary({
    interviewed: 4,
    topics: [topic("Hash functions", 3, 1, 0), topic("Resizing", 3, 1, 0), topic("Clustering", 0, 0, 0)],
  }), {
    lead: "The class showed strong understanding across the assessed topics.",
    gap: null,
  });
});

test("the summary describes the weakest verdict counts if no common mistake was recorded", () => {
  assert.deepEqual(classSummary({
    interviewed: 4,
    topics: [topic("Hash functions", 2, 0, 2)],
  }), {
    lead: "",
    gap: { topic: "Hash functions", detail: "2 students did not yet show understanding." },
  });
});

test("marks CSV preserves effective scores and escapes text for spreadsheets", () => {
  const row = {
    name: '=A1+"test", Jr.', roll: "123", takenAt: "2030-12-16T05:00:00.000Z", score: 0,
  };
  const csv = marksCsv([row, { ...row, name: "No mark", roll: null, takenAt: null, score: null }]);
  assert.equal(csv, 'Student,Roll number,Taken,Score out of 10\r\n"\'=A1+""test"", Jr.","123","2030-12-16T05:00:00.000Z",0.0\r\n"No mark","","",');
});
