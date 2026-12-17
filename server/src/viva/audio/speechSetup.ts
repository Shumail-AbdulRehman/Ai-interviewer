import type { readConfig } from "../../config/env.js";

/** Says at the start which services and models are in use, and which settings they still need. Never logs a key. */
export function logSpeechSetup(config: ReturnType<typeof readConfig>, env: NodeJS.ProcessEnv, logger: Pick<Console, "info" | "warn">) {
  const listening = config.VIVA_LISTENING_PROVIDER, voice = config.VIVA_VOICE_PROVIDER;
  const listeningModel = listening === "assemblyai" ? config.ASSEMBLYAI_STT_MODEL : config.ELEVENLABS_STT_MODEL;
  const voiceModel = voice === "assemblyai" ? config.ASSEMBLYAI_TTS_MODEL : config.ELEVENLABS_TTS_MODEL;
  logger.info(`Viva speech: listening ${listening} (${listeningModel}), voice ${voice} (${voiceModel})`);
  const used = [listening, voice];
  const needed = [
    ...(listening === "elevenlabs" && !env.ELEVENLABS_STT_API_KEY?.trim() || voice === "elevenlabs" ? ["ELEVENLABS_API_KEY"] : []),
    ...(used.includes("assemblyai") ? ["ASSEMBLYAI_API_KEY"] : []),
    ...(voice === "elevenlabs" ? ["ELEVENLABS_VOICE_ID"] : []),
  ];
  const missing = needed.filter(name => !env[name]?.trim());
  if (missing.length) logger.warn(`Viva speech is missing settings: ${missing.join(", ")}`);
}
