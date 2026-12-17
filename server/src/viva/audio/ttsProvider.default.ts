import { WebSocket } from "ws";
import { readConfig } from "../../config/env.js";
import { createAssemblyTtsProvider } from "./assemblyTtsProvider.js";
import { createTtsProvider, DEFAULT_TTS_VOICE_SETTINGS, type TtsProvider, type TtsVoiceProfile } from "./ttsProvider.js";

let provider: TtsProvider | undefined;
let voiceProfile: TtsVoiceProfile | undefined;

function getVoiceProfile(): TtsVoiceProfile {
  if (voiceProfile) return voiceProfile;
  const config = readConfig(process.env);
  if (config.VIVA_VOICE_PROVIDER === "assemblyai") return voiceProfile = {
    voiceId: config.ASSEMBLYAI_VOICE_ID,
    modelId: config.ASSEMBLYAI_TTS_MODEL,
    languageCode: config.VIVA_EXAMINER_LANGUAGE === "english" ? "en" : "ur",
    // This service has no such settings. The values only keep its recordings apart from the others.
    voiceSettings: DEFAULT_TTS_VOICE_SETTINGS,
  };
  return voiceProfile = {
    voiceId: config.ELEVENLABS_VOICE_ID ?? "",
    modelId: config.ELEVENLABS_TTS_MODEL,
    languageCode: config.ELEVENLABS_LANGUAGE_CODE,
    voiceSettings: {
      stability: config.ELEVENLABS_VOICE_STABILITY,
      similarity_boost: config.ELEVENLABS_VOICE_SIMILARITY,
      style: config.ELEVENLABS_VOICE_STYLE,
      speed: config.ELEVENLABS_VOICE_SPEED,
    },
  };
}

function getProvider(): TtsProvider {
  if (provider) return provider;
  const config = readConfig(process.env);
  if (config.VIVA_VOICE_PROVIDER === "assemblyai") return provider = createAssemblyTtsProvider({
    apiKey: process.env.ASSEMBLYAI_API_KEY?.trim() ?? "",
    voiceId: config.ASSEMBLYAI_VOICE_ID,
    modelId: config.ASSEMBLYAI_TTS_MODEL,
    language: config.VIVA_EXAMINER_LANGUAGE === "english" ? "english" : "urdu",
    fetch: globalThis.fetch,
    now: () => new Date(),
    logger: console,
  });
  return provider = createTtsProvider({
    apiKey: process.env.ELEVENLABS_API_KEY?.trim() ?? "",
    ...getVoiceProfile(),
    fetch: globalThis.fetch,
    WebSocket,
    now: () => new Date(),
    logger: console,
  });
}

export const ttsProvider: TtsProvider & { readonly voiceProfile: TtsVoiceProfile } = {
  get voiceProfile() {
    return getVoiceProfile();
  },
  async synthesize(text, options) {
    return getProvider().synthesize(text, options);
  },
  openStream(options) {
    return getProvider().openStream(options);
  },
};
