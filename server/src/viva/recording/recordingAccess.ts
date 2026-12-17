import type { PrismaClient } from "../../generated/prisma/client.js";
import type { InterviewRecordingView } from "../contracts/dto.js";

const DAY_MS = 24 * 60 * 60_000;

/** True when the database does not have the recordings table yet. The code then works as if nothing was recorded. */
export const isTableMissing = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error && error.code === "P2021";

type Deps = {
  db: Pick<PrismaClient, "interviewRecording">;
  download(publicId: string, format: string): Promise<Buffer>;
  keepDays: number;
};

/** Reads stored sound. The caller checks who is asking. */
export function createRecordingAccess({ db, download, keepDays }: Deps) {
  return {
    async list(attemptId: string): Promise<InterviewRecordingView> {
      const rows = await db.interviewRecording.findMany({
        where: { attemptId, uploadedAt: { not: null } },
        orderBy: [{ startMs: "asc" }, { id: "asc" }],
        select: { id: true, speaker: true, messageSequence: true, startMs: true, durationMs: true, createdAt: true },
      }).catch((error: unknown) => {
        if (isTableMissing(error)) return [];
        throw error;
      });
      const oldest = Math.min(...rows.map(({ createdAt }) => createdAt.getTime()));
      return {
        pieces: rows.map(({ id, speaker, messageSequence, startMs, durationMs }) => ({
          id, speaker: speaker === "ASSISTANT" ? "examiner" : "student", sequence: messageSequence, startMs, durationMs,
        })),
        deletedOn: rows.length ? new Date(oldest + keepDays * DAY_MS).toISOString() : null,
      };
    },
    /** Null when this interview has no such piece. */
    async audio(attemptId: string, pieceId: string): Promise<{ audio: Buffer; mimeType: string } | null> {
      const row = await db.interviewRecording.findFirst({
        where: { id: pieceId, attemptId, uploadedAt: { not: null } }, select: { storagePublicId: true, mimeType: true },
      }).catch((error: unknown) => {
        if (isTableMissing(error)) return null;
        throw error;
      });
      if (!row) return null;
      return { mimeType: row.mimeType, audio: await download(row.storagePublicId, row.mimeType === "audio/wav" ? "wav" : "mp3") };
    },
  };
}

export type RecordingAccess = ReturnType<typeof createRecordingAccess>;
