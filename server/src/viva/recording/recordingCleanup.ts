import type { PrismaClient } from "../../generated/prisma/client.js";
import { isTableMissing } from "./recordingAccess.js";

const DAY_MS = 24 * 60 * 60_000;
const BATCH_SIZE = 20;

type Deps = {
  db: Pick<PrismaClient, "interviewRecording">;
  deleteFile(publicId: string): Promise<void>;
  keepDays: number;
  now(): Date;
};

/** Deletes sound that is older than the limit. The file goes first, so a failed deletion is tried again. */
export function createRecordingCleanup({ db, deleteFile, keepDays, now }: Deps) {
  return async (): Promise<{ deleted: number; failed: number }> => {
    const old = await db.interviewRecording.findMany({
      where: { createdAt: { lt: new Date(now().getTime() - keepDays * DAY_MS) } },
      orderBy: { createdAt: "asc" }, take: BATCH_SIZE, select: { id: true, storagePublicId: true },
    }).catch((error: unknown) => {
      if (isTableMissing(error)) return [];
      throw error;
    });
    const results = await Promise.allSettled(old.map(async ({ id, storagePublicId }) => {
      await deleteFile(storagePublicId);
      await db.interviewRecording.deleteMany({ where: { id } });
    }));
    const failed = results.filter(({ status }) => status === "rejected").length;
    return { deleted: results.length - failed, failed };
  };
}
