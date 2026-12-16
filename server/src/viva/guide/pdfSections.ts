import type { PageTextResult } from "pdf-parse";
import { extractResumeText } from "../../utils/resume.utils.js";

const MAX_PDF_CHARS = 60_000;
const numberedHeading = /^(?:\d+(?:\.\d+)*[.)]|\d+(?:\.\d+)+)\s+\p{L}/u;
const namedHeading = /^(?:section|chapter)\s+\d+(?:\.\d+)*(?:$|[\s.:)])/iu;

export type PdfSection = { section: string; page: number; text: string };
export type PdfSections = { sections: PdfSection[]; truncated: boolean };

function pagesFromText(text: string): PageTextResult[] {
  if (text.includes("\f")) {
    return text.split("\f").map((pageText, index) => ({ num: index + 1, text: pageText }));
  }

  const pages: PageTextResult[] = [];
  let start = 0;
  for (const marker of text.matchAll(/^[ \t]*--[ \t]+(\d+)[ \t]+of[ \t]+\d+[ \t]+--[ \t]*$/gm)) {
    pages.push({ num: Number(marker[1]), text: text.slice(start, marker.index) });
    start = marker.index + marker[0].length;
  }
  const remaining = text.slice(start);
  if (remaining.trim()) {
    pages.push({ num: (pages.at(-1)?.num ?? 0) + 1, text: remaining });
  }
  return pages;
}

function sectionsForPage(page: number, text: string): PdfSection[] {
  const sections: PdfSection[] = [];
  let section = `Page ${page}`;
  let lines: string[] = [];

  function finishSection() {
    const body = lines.join("\n").trim();
    if (body) sections.push({ section, page, text: body });
  }

  for (const line of text.split(/\r?\n/)) {
    const label = line.trim();
    if (label.length <= 100 && (numberedHeading.test(label) || namedHeading.test(label))) {
      finishSection();
      section = label;
      lines = [];
    }
    lines.push(line);
  }
  finishSection();
  return sections;
}

export function splitPdfSections(input: readonly PageTextResult[] | string): PdfSections {
  const pages = typeof input === "string" ? pagesFromText(input) : input;
  const sections: PdfSection[] = [];
  let chars = 0;

  for (const { num, text } of pages) {
    const pageText = text.trim();
    if (chars + pageText.length > MAX_PDF_CHARS) {
      if (chars === 0) {
        const prefix = pageText.slice(0, MAX_PDF_CHARS).replace(/[\uD800-\uDBFF]$/, "");
        sections.push(...sectionsForPage(num, prefix));
      }
      return { sections, truncated: true };
    }
    sections.push(...sectionsForPage(num, pageText));
    chars += pageText.length;
  }

  return { sections, truncated: false };
}

export async function readPdfSections(buffer: Buffer): Promise<PdfSections> {
  // The shared extractor omits page markers. Unmarked text is treated as one page.
  return splitPdfSections(await extractResumeText(buffer));
}
