import "dotenv/config";
import { z } from "zod";
import { DEFAULT_ASSEMBLY_STT_MODEL } from "../services/assemblyRealtimeStt.service.js";
import { DEFAULT_ELEVENLABS_STT_MODEL } from "../services/elevenLabsRealtimeStt.service.js";
import { DEFAULT_ASSEMBLY_TTS_MODEL } from "../viva/audio/assemblyTtsProvider.js";
import { DEFAULT_TTS_LANGUAGE_CODE, DEFAULT_TTS_MODEL, DEFAULT_TTS_VOICE_SETTINGS } from "../viva/audio/ttsProvider.js";

// The fastest model that held the conversation targets in docs/research/live-probe-results.md.
const DEFAULT_LIVE_MODEL = "gpt-6-luna";

const boolean = z.enum(["true", "false"]).default("false").transform(value => value === "true");
const model = z.string().trim().min(1).optional();
/** An empty line in the settings file means "not set". */
const unlessEmpty = <T extends z.ZodType>(schema: T) => z.preprocess(value => typeof value === "string" && !value.trim() ? undefined : value, schema);
const speechService = z.enum(["elevenlabs", "assemblyai"]);
const numeric = z.string().trim().min(1).pipe(z.coerce.number());
const voiceLevel = numeric.pipe(z.number().min(0).max(1));
const waitMs = numeric.pipe(z.number().int().min(100).max(60_000));
const timezone = z.string().min(1).refine(value => {
  if (/^[+-]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, "Expected a supported IANA timezone");

const schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CLIENT_ORIGINS: z.string().default("http://localhost:5173"),
  ASSIGNMENT_INTERVIEWS_ENABLED: boolean,
  ENABLE_LEGACY_CV: boolean,
  VIVA_TIMEZONE: timezone.default("Asia/Karachi"),
  VIVA_GUIDE_MODEL: model,
  VIVA_LIVE_MODEL: model,
  VIVA_MARKING_MODEL: model,
  VIVA_WAIT_FINISHED_MS: waitMs.default(600),
  VIVA_WAIT_UNSURE_MS: waitMs.default(1_200),
  VIVA_WAIT_UNFINISHED_MS: waitMs.default(2_500),
  VIVA_WAIT_MAX_MS: waitMs.default(4_000),
  VIVA_REPLY_SLOW_MS: waitMs.default(1_500),
  VIVA_REPLY_TIMEOUT_MS: waitMs.default(4_000),
  /** The speech service for whichever of the next two is not set. */
  VIVA_SPEECH_PROVIDER: speechService.default("elevenlabs"),
  /** Who turns the student's speech into text. */
  VIVA_LISTENING_PROVIDER: unlessEmpty(speechService.optional()),
  /** Who speaks for the examiner. */
  VIVA_VOICE_PROVIDER: unlessEmpty(speechService.optional()),
  /**
   * Set to false on a second worker that shares the database with the main one, such as a laptop trying another
   * speech service. It then leaves new assignments to the main worker and only adds the recordings of its own voice.
   */
  VIVA_WORKER_PREPARES: z.enum(["true", "false"]).default("true").transform(value => value === "true"),
  /** How fast the browser plays the examiner's voice. 1 is the normal speed. */
  VIVA_SPEECH_RATE: unlessEmpty(numeric.pipe(z.number().min(0.8).max(1)).default(0.9)),
  /** Keep the sound of each interview for the teacher. Needs the InterviewRecording table. */
  VIVA_RECORD_AUDIO: boolean,
  VIVA_RECORDING_DAYS: numeric.pipe(z.number().int().min(1).max(365)).default(90),
  ASSEMBLYAI_STT_MODEL: unlessEmpty(z.string().trim().default(DEFAULT_ASSEMBLY_STT_MODEL)),
  ASSEMBLYAI_TTS_MODEL: unlessEmpty(z.string().trim().default(DEFAULT_ASSEMBLY_TTS_MODEL)),
  ASSEMBLYAI_VOICE_ID: z.string().trim().transform(value => value || "aai-peter").default("aai-peter"),
  ELEVENLABS_STT_LANGUAGE: z.enum(["ur", "en", "auto"]).default("ur"),
  ELEVENLABS_STT_MODEL: unlessEmpty(z.string().trim().default(DEFAULT_ELEVENLABS_STT_MODEL)),
  ELEVENLABS_TTS_MODEL: unlessEmpty(model),
  ELEVENLABS_VOICE_ID: z.string().trim().transform(value => value || undefined).optional(),
  ELEVENLABS_VOICE_STABILITY: voiceLevel.default(DEFAULT_TTS_VOICE_SETTINGS.stability),
  ELEVENLABS_VOICE_SIMILARITY: voiceLevel.default(DEFAULT_TTS_VOICE_SETTINGS.similarity_boost),
  ELEVENLABS_VOICE_STYLE: voiceLevel.default(DEFAULT_TTS_VOICE_SETTINGS.style),
  ELEVENLABS_VOICE_SPEED: numeric.pipe(z.number().min(0.7).max(1.2)).default(DEFAULT_TTS_VOICE_SETTINGS.speed),
  ELEVENLABS_LANGUAGE_CODE: z.string().trim().toLowerCase().regex(/^[a-z]{2,3}$/).default(DEFAULT_TTS_LANGUAGE_CODE),
  VIVA_EXAMINER_GENDER: z.enum(["female", "male", "neutral"]).default("neutral"),
  VIVA_EXAMINER_LANGUAGE: z.enum(["english", "urdu_mix"]).default("english"),
  VIVA_SPEECH_SCRIPT: z.enum(["roman", "urdu"]).default("roman"),
}).superRefine((env, ctx) => {
  const ordered = [
    ["VIVA_WAIT_FINISHED_MS", "VIVA_WAIT_UNSURE_MS"], ["VIVA_WAIT_UNSURE_MS", "VIVA_WAIT_UNFINISHED_MS"],
    ["VIVA_WAIT_UNFINISHED_MS", "VIVA_WAIT_MAX_MS"], ["VIVA_REPLY_SLOW_MS", "VIVA_REPLY_TIMEOUT_MS"],
  ] as const;
  for (const [shorter, longer] of ordered) {
    if (env[shorter] > env[longer]) ctx.addIssue({ code: "custom", path: [shorter], message: `${shorter} must not exceed ${longer}.` });
  }
});

export function readConfig(env: NodeJS.ProcessEnv) {
  const parsed = schema.parse(env);
  const interview = env.OPENAI_INTERVIEW_MODEL?.trim() || "gpt-5.6-luna";
  return {
    ...parsed,
    VIVA_LISTENING_PROVIDER: parsed.VIVA_LISTENING_PROVIDER ?? parsed.VIVA_SPEECH_PROVIDER,
    VIVA_VOICE_PROVIDER: parsed.VIVA_VOICE_PROVIDER ?? parsed.VIVA_SPEECH_PROVIDER,
    ELEVENLABS_TTS_MODEL: parsed.ELEVENLABS_TTS_MODEL ??
      (parsed.VIVA_EXAMINER_LANGUAGE === "english" ? "eleven_flash_v2_5" : DEFAULT_TTS_MODEL),
    VIVA_GUIDE_MODEL: parsed.VIVA_GUIDE_MODEL ?? interview,
    VIVA_LIVE_MODEL: parsed.VIVA_LIVE_MODEL ?? (env.OPENAI_FAST_INTERVIEW_MODEL?.trim() || DEFAULT_LIVE_MODEL),
    VIVA_MARKING_MODEL: parsed.VIVA_MARKING_MODEL ?? (env.OPENAI_EVALUATION_MODEL?.trim() || interview),
  };
}

export const config = readConfig(process.env);
export const clientOrigins = config.CLIENT_ORIGINS.split(",").map(origin => origin.trim()).filter(Boolean);

/** After sleep or a network change, a connection can look open while nothing answers. Without these limits a query on it waits for many minutes. */
export const databaseTimeouts = { connectionTimeoutMillis: 10_000, query_timeout: 30_000 };

export function queueDatabaseUrl() {
  const url = process.env.QUEUE_DATABASE_URL || process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("QUEUE_DATABASE_URL, DIRECT_URL, or DATABASE_URL is required for Viva jobs.");
  return url;
}
