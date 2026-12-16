import assert from "node:assert/strict";
import { test } from "node:test";
import { splitPdfSections } from "../src/viva/guide/pdfSections.js";

test("numbered headings produce sections using the original page numbers", () => {
  const result = splitPdfSections([
    { num: 2, text: "Assignment overview\n\n1. Hash functions\nChoose a hash.\n1.1 Collisions\nExplain a collision." },
    { num: 4, text: "2) Resizing\nCompute the new index." },
  ]);

  assert.deepEqual(result, {
    sections: [
      { section: "Page 2", page: 2, text: "Assignment overview" },
      { section: "1. Hash functions", page: 2, text: "1. Hash functions\nChoose a hash." },
      { section: "1.1 Collisions", page: 2, text: "1.1 Collisions\nExplain a collision." },
      { section: "2) Resizing", page: 4, text: "2) Resizing\nCompute the new index." },
    ],
    truncated: false,
  });
});

test("a page without a heading uses its page number and a blank page adds no section", () => {
  assert.deepEqual(
    splitPdfSections([{ num: 3, text: "Trace the search." }, { num: 4, text: " \n " }]),
    { sections: [{ section: "Page 3", page: 3, text: "Trace the search." }], truncated: false },
  );
});

test("joined text preserves page boundaries from form feeds or PDFParse footer markers", () => {
  const expected = [
    { section: "Page 1", page: 1, text: "Trace the search." },
    { section: "Section 2", page: 3, text: "Section 2\nCompare two approaches." },
  ];
  assert.deepEqual(splitPdfSections("Trace the search.\f\fSection 2\nCompare two approaches.").sections, expected);
  assert.deepEqual(
    splitPdfSections("Trace the search.\n-- 1 of 3 --\n\n-- 2 of 3 --\n\nSection 2\nCompare two approaches.\n-- 3 of 3 --").sections,
    expected,
  );
});

test("joined text without markers assigns all detected sections to page one", () => {
  const result = splitPdfSections("1. Hashing\nExplain a hash.\n\n2. Resizing\nExplain rehashing.");

  assert.deepEqual(result.sections.map(({ section, page }) => ({ section, page })), [
    { section: "1. Hashing", page: 1 },
    { section: "2. Resizing", page: 1 },
  ]);
});

test("the character cap keeps the first complete pages and sets truncated", () => {
  const firstPage = { num: 1, text: "x".repeat(60_000) };
  const sections = [{ section: "Page 1", page: 1, text: firstPage.text }];

  assert.deepEqual(splitPdfSections([firstPage]), { sections, truncated: false });
  assert.deepEqual(
    splitPdfSections([firstPage, { num: 2, text: "Later material" }]),
    { sections, truncated: true },
  );
});

test("an oversized first page keeps its prefix within the character cap", () => {
  const prefix = "x".repeat(59_999);
  const result = splitPdfSections(prefix + "😀More text");

  assert.deepEqual(result, {
    sections: [{ section: "Page 1", page: 1, text: prefix }],
    truncated: true,
  });
});
