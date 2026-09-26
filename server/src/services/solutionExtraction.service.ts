import path from "node:path";
import yauzl, { type Entry, type ZipFile } from "yauzl";
import { extractResumeText } from "../utils/resume.utils.js";

const maxText = 30_000;
const maxArchiveEntries = 50;
const maxEntryBytes = 2 * 1024 * 1024;
const maxExpandedBytes = 8 * 1024 * 1024;
const textExtensions = new Set([".txt", ".md", ".js", ".ts", ".tsx", ".jsx", ".py", ".java", ".c", ".cpp", ".cs", ".json", ".sql", ".css"]);

export class SolutionExtractionError extends Error {
  constructor(public code: "UNSAFE_ARCHIVE" | "UNSUPPORTED_CONTENT" | "UNREADABLE_CONTENT", message: string) { super(message); }
}

function text(buffer: Buffer) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buffer).replace(/\r\n/g, "\n").slice(0, maxText).trim(); }
  catch { throw new SolutionExtractionError("UNREADABLE_CONTENT", "File text must use UTF-8 encoding."); }
}
function decodeXml(value: string) {
  return value.replace(/<w:p\b[^>]*>/g, "\n").replace(/<w:tab\b[^>]*\/?\s*>/g, "\t").replace(/<[^>]+>/g, " ").replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_all, entity: string) => {
    if (entity === "amp") return "&"; if (entity === "lt") return "<"; if (entity === "gt") return ">"; if (entity === "quot") return '"'; if (entity === "apos") return "'";
    const codePoint = entity.startsWith("#x") ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10);
    return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : "";
  }).replace(/[ \t]{2,}/g, " ").slice(0, maxText).trim();
}
function openZip(buffer: Buffer): Promise<ZipFile> {
  return new Promise((resolve, reject) => yauzl.fromBuffer(buffer, { lazyEntries: true, autoClose: true, validateEntrySizes: true }, (error, zip) => error || !zip ? reject(error ?? new Error("Could not open archive.")) : resolve(zip)));
}
function openEntry(zip: ZipFile, entry: Entry): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    zip.openReadStream(entry, (error, stream) => {
      if (error || !stream) { reject(error ?? new Error("Could not read archive entry.")); return; }
      const chunks: Buffer[] = []; let bytes = 0;
      stream.on("data", (chunk: Buffer) => { bytes += chunk.length; if (bytes > maxEntryBytes) { stream.destroy(new SolutionExtractionError("UNSAFE_ARCHIVE", "Archive entry is too large.")); return; } chunks.push(chunk); });
      stream.on("error", reject);
      stream.on("end", () => resolve(Buffer.concat(chunks)));
    });
  });
}
function validEntry(entry: Entry) {
  const name = entry.fileName;
  if (!name || name.startsWith("/") || name.includes("\\") || name.split("/").some(part => part === ".." || part === ".")) return false;
  const mode = (entry.externalFileAttributes >>> 16) & 0o170000;
  if (mode === 0o120000) return false;
  if ((entry.generalPurposeBitFlag & 1) !== 0) return false;
  return true;
}

async function extractArchive(buffer: Buffer, docx: boolean): Promise<string> {
  let zip: ZipFile;
  try { zip = await openZip(buffer); }
  catch { throw new SolutionExtractionError("UNREADABLE_CONTENT", "This archive could not be read."); }
  return new Promise((resolve, reject) => {
    let count = 0; let expanded = 0; const pieces: string[] = []; let settled = false;
    const fail = (error: unknown) => { if (settled) return; settled = true; zip.close(); reject(error instanceof SolutionExtractionError ? error : new SolutionExtractionError("UNREADABLE_CONTENT", "This archive could not be read.")); };
    zip.on("error", fail);
    zip.on("entry", (entry: Entry) => {
      if (!validEntry(entry)) { fail(new SolutionExtractionError("UNSAFE_ARCHIVE", "Archive contains an unsafe path or entry.")); return; }
      count += 1; expanded += entry.uncompressedSize;
      if (count > maxArchiveEntries || expanded > maxExpandedBytes || entry.uncompressedSize > maxEntryBytes || entry.uncompressedSize > Math.max(1, entry.compressedSize) * 100) { fail(new SolutionExtractionError("UNSAFE_ARCHIVE", "Archive exceeds safe extraction limits.")); return; }
      if (entry.fileName.endsWith("/")) { zip.readEntry(); return; }
      const wanted = docx ? entry.fileName === "word/document.xml" : textExtensions.has(path.extname(entry.fileName).toLowerCase());
      if (!wanted) { zip.readEntry(); return; }
      openEntry(zip, entry).then(content => {
        try {
          const decoded = docx ? decodeXml(text(content)) : text(content);
          if (decoded) pieces.push(docx ? decoded : `${entry.fileName}\n${decoded}`);
          zip.readEntry();
        } catch (error) { fail(error); }
      }).catch(fail);
    });
    zip.on("end", () => {
      if (settled) return;
      settled = true;
      const result = pieces.join("\n\n").slice(0, maxText).trim();
      if (!result) { reject(new SolutionExtractionError("UNSUPPORTED_CONTENT", docx ? "DOCX contains no readable document text." : "ZIP contains no readable source or text files.")); return; }
      resolve(result);
    });
    zip.readEntry();
  });
}

export async function extractSolutionText(buffer: Buffer, filename: string): Promise<string> {
  const extension = path.extname(filename).toLowerCase();
  if (textExtensions.has(extension)) {
    const result = text(buffer);
    if (!result) throw new SolutionExtractionError("UNREADABLE_CONTENT", "This file has no readable text.");
    return result;
  }
  if (extension === ".pdf") {
    try { const result = (await extractResumeText(buffer)).slice(0, maxText).trim(); if (result) return result; }
    catch { /* Fall through to a safe client error. */ }
    throw new SolutionExtractionError("UNREADABLE_CONTENT", "PDF has no selectable text.");
  }
  if (extension === ".docx" || extension === ".zip") return extractArchive(buffer, extension === ".docx");
  throw new SolutionExtractionError("UNSUPPORTED_CONTENT", "This file type is not supported.");
}
