import { setTimeout as wait } from "node:timers/promises";
import { prisma } from "../../lib/prisma.js";
import { uploadPrivateRawAsset } from "../../services/cloudinary.service.js";
import { createRecorder } from "./recorder.js";
import { createRecordingStore } from "./recordingStore.js";

const now = () => new Date();
const waiting = { bytes: 0 };

export function recordInterview({ attemptId, ...timing }: { attemptId: string; sampleRate: number; startedAt: Date }) {
  return createRecorder({
    ...timing, waiting, now, wait: ms => wait(ms), logger: console,
    store: createRecordingStore({ attemptId, db: prisma, upload: uploadPrivateRawAsset, now }),
  });
}
