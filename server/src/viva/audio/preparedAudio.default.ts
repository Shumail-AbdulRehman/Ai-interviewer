import { prisma } from "../../lib/prisma.js";
import { deletePrivateRawAsset, downloadPrivateRawAsset, uploadPrivateRawAsset } from "../../services/cloudinary.service.js";
import { createPreparedAudioStore } from "./preparedAudio.js";
import { ttsProvider } from "./ttsProvider.default.js";

export const { ensureGlobalPhrases, prepareAssignmentAudio, loadAssignmentAudio } = createPreparedAudioStore({
  db: prisma,
  tts: ttsProvider,
  storage: {
    uploadPrivateRawAsset,
    deletePrivateRawAsset,
    download: publicId => downloadPrivateRawAsset(publicId, "mp3"),
  },
  voiceId: process.env.ELEVENLABS_VOICE_ID?.trim() ?? "",
  modelId: process.env.ELEVENLABS_TTS_MODEL?.trim() || "eleven_flash_v2_5",
  now: () => new Date(),
});
