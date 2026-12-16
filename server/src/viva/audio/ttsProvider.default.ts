import { WebSocket } from "ws";
import { readConfig } from "../../config/env.js";
import { createTtsProvider, type TtsProvider, type TtsVoiceProfile } from "./ttsProvider.js";

let provider: TtsProvider | undefined;
let voiceProfile: TtsVoiceProfile | undefined;

function getVoiceProfile(): TtsVoiceProfile {
  if (voiceProfile) return voiceProfile;
  const config = readConfig(process.env);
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
  return provider ??= createTtsProvider({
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
