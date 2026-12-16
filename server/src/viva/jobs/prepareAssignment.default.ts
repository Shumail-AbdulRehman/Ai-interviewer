import { PDFParse } from "pdf-parse";
import { prisma } from "../../lib/prisma.js";
import { createPrivateDownloadUrl } from "../../services/cloudinary.service.js";
import { ensureGlobalPhrases, prepareAssignmentAudio } from "../audio/preparedAudio.default.js";
import { generateTopicGuide } from "../guide/generateTopicGuide.default.js";
import { scheduleStudents } from "../schedule/scheduleStudents.default.js";
import { createPrepareAssignment } from "./prepareAssignment.js";

export const prepareAssignment = createPrepareAssignment({
  db: prisma,
  async downloadPdf(publicId) {
    const response = await fetch(createPrivateDownloadUrl(publicId, "pdf"), {
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error(`Assignment PDF download failed (HTTP ${response.status}).`);
    }
    return Buffer.from(await response.arrayBuffer());
  },
  async extractPages(buffer) {
    const parser = new PDFParse({ data: buffer });
    try {
      return (await parser.getText({ pageJoiner: "" })).pages;
    } finally {
      await parser.destroy();
    }
  },
  generateTopicGuide,
  ensureGlobalPhrases,
  prepareAssignmentAudio,
  scheduleStudents,
  now: () => new Date(),
  logger: console,
});
