import { randomBytes } from "node:crypto";
import type { PrismaClient } from "../../generated/prisma/client.js";
import type { uploadPrivateRawAsset } from "../../services/cloudinary.service.js";
import type { RecordingStore } from "./recorder.js";

type Deps = {
  attemptId: string;
  db: Pick<PrismaClient, "interviewRecording">;
  upload: typeof uploadPrivateRawAsset;
  now(): Date;
};

/** The row comes first, so a file can never exist without the row that will delete it later. */
export function createRecordingStore({ attemptId, db, upload, now }: Deps): RecordingStore {
  return {
    async save({ audio, ...piece }) {
      const folder = `viva/recordings/${attemptId}`;
      const filename = `${randomBytes(16).toString("hex")}.${piece.mimeType === "audio/wav" ? "wav" : "mp3"}`;
      const storagePublicId = `${folder}/${filename}`;
      const { id } = await db.interviewRecording.create({
        data: { ...piece, attemptId, bytes: audio.length, storagePublicId, createdAt: now() }, select: { id: true },
      });
      await upload({ buffer: audio, filename, mimeType: piece.mimeType, folder, publicId: storagePublicId });
      await db.interviewRecording.updateMany({ where: { id }, data: { uploadedAt: now() } });
      return id;
    },
    async setLine(id, messageSequence) {
      await db.interviewRecording.updateMany({ where: { id }, data: { messageSequence } });
    },
  };
}
