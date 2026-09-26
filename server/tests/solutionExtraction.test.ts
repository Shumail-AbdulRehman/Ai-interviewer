import assert from "node:assert/strict";
import test from "node:test";
import yazl from "yazl";
import { extractSolutionText, SolutionExtractionError } from "../src/services/solutionExtraction.service.js";

async function zip(entries: Array<[string, string]>) {
  const archive = new yazl.ZipFile();
  for (const [name, contents] of entries) archive.addBuffer(Buffer.from(contents), name);
  archive.end();
  const chunks: Buffer[] = [];
  for await (const chunk of archive.outputStream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

test("plain text and source files yield bounded context", async () => {
  assert.equal(await extractSolutionText(Buffer.from("function solve() { return 1; }"), "solution.ts"), "function solve() { return 1; }");
  await assert.rejects(extractSolutionText(Buffer.from([0xff, 0xfe]), "solution.ts"), SolutionExtractionError);
});

test("ZIP extracts readable source entries without binary content", async () => {
  const archive = await zip([["src/main.py", "print('ready')"], ["image.png", "pretend image"]]);
  assert.match(await extractSolutionText(archive, "solution.zip"), /src\/main.py\nprint\('ready'\)/);
});

test("DOCX extracts document text only", async () => {
  const archive = await zip([["word/document.xml", "<w:document><w:p><w:t>Answer &amp; explanation</w:t></w:p></w:document>"], ["word/other.xml", "ignore me"]]);
  const result = await extractSolutionText(archive, "solution.docx");
  assert.match(result, /Answer & explanation/);
  assert.doesNotMatch(result, /ignore me/);
});

test("archive compression bomb is rejected before decompression", async () => {
  const archive = await zip([["large.txt", "x".repeat(400_000)]]);
  await assert.rejects(extractSolutionText(archive, "solution.zip"), (error: unknown) => error instanceof SolutionExtractionError && error.code === "UNSAFE_ARCHIVE");
});
