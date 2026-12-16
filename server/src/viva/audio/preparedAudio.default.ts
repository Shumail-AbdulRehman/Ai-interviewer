import { prisma } from "../../lib/prisma.js";
import { createPrivateDownloadUrl, deletePrivateRawAsset, uploadPrivateRawAsset } from "../../services/cloudinary.service.js";
import { createPreparedAudioStore } from "./preparedAudio.js";
import { ttsProvider } from "./ttsProvider.default.js";

export const { ensureGlobalPhrases, prepareAssignmentAudio, loadAssignmentAudio } = createPreparedAudioStore({
  db: prisma,
  tts: ttsProvider,
  storage: {
    uploadPrivateRawAsset,
    deletePrivateRawAsset,
    async download(publicId) {
      const response = await fetch(createPrivateDownloadUrl(publicId, "mp3"));
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        throw new Error(`Prepared audio download failed (HTTP ${response.status}).`);
      }
      return Buffer.from(await response.arrayBuffer());
    },
  },
  voiceId: process.env.ELEVENLABS_VOICE_ID?.trim() ?? "",
  modelId: process.env.ELEVENLABS_TTS_MODEL?.trim() || "eleven_flash_v2_5",
  now: () => new Date(),
});
