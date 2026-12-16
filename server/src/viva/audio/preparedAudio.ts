import { createHash } from "node:crypto";
import type { Prisma } from "../../generated/prisma/client.js";
import type { uploadPrivateRawAsset } from "../../services/cloudinary.service.js";
import { topicGuideSchema, type TopicGuide } from "../contracts/topicGuide.js";
import { PHRASES } from "./phrases.js";
import { DEFAULT_TTS_LANGUAGE_CODE, DEFAULT_TTS_VOICE_SETTINGS, type TtsProvider, type TtsVoiceProfile } from "./ttsProvider.js";

const CONCURRENCY = 3;
const CACHE_SIZE = 50;
const SAMPLE_RATE = 44_100;
const SAMPLES_PER_FRAME = 1152;
const MPEG1_LAYER_III_KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];

type Clip = { key: string; text: string; textHash: string };
type ClipIdentity = { assignmentId: string | null; key: string; textHash: string; voiceId: string; modelId: string };
type StoredClip = { key: string; storagePublicId: string };

export type PreparedAudioDeps = {
  db: {
    assignment: {
      findUnique(args: { where: { id: string }; select: { topicGuide: true } }): Promise<{ topicGuide: Prisma.JsonValue } | null>;
    };
    preparedAudio: {
      findFirst(args: { where: ClipIdentity; select: { storagePublicId: true } }): Promise<{ storagePublicId: string } | null>;
      findMany(args: {
        where: Prisma.PreparedAudioWhereInput;
        select: { key: true; storagePublicId: true };
        orderBy: Prisma.PreparedAudioOrderByWithRelationInput[];
      }): Promise<StoredClip[]>;
      createMany(args: { data: Prisma.PreparedAudioCreateManyInput; skipDuplicates: true }): Promise<{ count: number }>;
    };
  };
  tts: Pick<TtsProvider, "synthesize"> & { readonly voiceProfile?: TtsVoiceProfile };
  storage: {
    uploadPrivateRawAsset(input: Parameters<typeof uploadPrivateRawAsset>[0]): Promise<{ publicId: string }>;
    download(publicId: string): Promise<Buffer>;
    deletePrivateRawAsset(publicId: string): Promise<void>;
  };
  voiceId: string;
  modelId: string;
  now(): Date;
};

function mp3DurationMs(audio: Buffer): number {
  let offset = 0;
  if (audio.length >= 10 && audio.toString("ascii", 0, 3) === "ID3") {
    // ID3v2 stores the tag size in four 7-bit bytes, excluding the header and optional footer.
    const tagSize = audio.subarray(6, 10).reduce((size, byte) => size * 128 + (byte & 0x7f), 0);
    const hasFooter = audio[3] === 4 && (audio[5] & 0x10) !== 0;
    offset = 10 + tagSize + (hasFooter ? 10 : 0);
  }

  let frames = 0;
  while (offset + 4 <= audio.length) {
    // The requested 44.1 kHz format uses MPEG-1 Layer III. The protection bit can vary.
    const flags = audio[offset + 2];
    const bitrate = MPEG1_LAYER_III_KBPS[flags >> 4];
    if (audio[offset] !== 0xff || (audio[offset + 1] & 0xfe) !== 0xfa || (flags & 0x0c) !== 0 || !bitrate) break;
    const padding = (flags & 0x02) >> 1;
    const frameBytes = Math.floor(144_000 * bitrate / SAMPLE_RATE) + padding;
    if (offset + frameBytes > audio.length) break;
    offset += frameBytes;
    frames++;
  }
  if (!frames) throw new Error("TTS returned no complete 44.1 kHz MP3 frames.");
  return Math.round(frames * SAMPLES_PER_FRAME * 1000 / SAMPLE_RATE);
}

function ttsFailed(key: string, cause: unknown): Error {
  return Object.assign(new Error(`Could not synthesize prepared audio for ${key}.`, { cause }), { code: "TTS_FAILED" });
}

export function createPreparedAudioStore(deps: PreparedAudioDeps) {
  const { db, tts, storage, now } = deps;
  const { voiceId, modelId, languageCode, voiceSettings } = tts.voiceProfile ?? {
    voiceId: deps.voiceId,
    modelId: deps.modelId,
    languageCode: DEFAULT_TTS_LANGUAGE_CODE,
    voiceSettings: DEFAULT_TTS_VOICE_SETTINGS,
  };
  const { stability, similarity_boost, style, speed } = voiceSettings;
  // Both existing unique indexes include textHash. Namespace it so different profiles can coexist without a migration.
  const profilePrefix = createHash("sha256")
    .update(JSON.stringify([modelId, languageCode, stability, similarity_boost, style, speed]))
    .digest("hex") + ":";

  function clip(key: string, text: string): Clip {
    return { key, text, textHash: profilePrefix + createHash("sha256").update(text).digest("hex") };
  }

  const globalClips = Object.entries(PHRASES).map(([key, text]) => clip(key, text));

  function assignmentClips(guide: TopicGuide): Clip[] {
    return guide.topics.flatMap(topic => {
      const clips = [clip(`topic_opener:${topic.id}`, topic.openingQuestion)];
      if (topic.easierQuestion) clips.push(clip(`topic_easier:${topic.id}`, topic.easierQuestion));
      if (topic.openerEnglish) clips.push(clip(`topic_opener_en:${topic.id}`, topic.openerEnglish));
      if (topic.easierQuestionEnglish) clips.push(clip(`topic_easier_en:${topic.id}`, topic.easierQuestionEnglish));
      topic.otherOpeners?.forEach(({ text, english }, index) => {
        clips.push(clip(`topic_opener:${topic.id}:${index + 1}`, text), clip(`topic_opener_en:${topic.id}:${index + 1}`, english));
      });
      for (const point of topic.understandingPoints) {
        if (point.followUp) clips.push(clip(`point_follow_up:${point.id}`, point.followUp));
        if (point.followUpEnglish) clips.push(clip(`point_follow_up_en:${point.id}`, point.followUpEnglish));
      }
      return clips;
    });
  }

  const cache = new Map<string, Map<string, Buffer>>();
  const loading = new Map<string, Promise<Map<string, Buffer>>>();
  const preparing = new Map<string, Promise<void>>();
  const waiting: Array<() => void> = [];
  let active = 0;

  function invalidate(assignmentId: string | null) {
    if (assignmentId === null) {
      cache.clear();
      loading.clear();
    } else {
      cache.delete(assignmentId);
      loading.delete(assignmentId);
    }
  }

  async function synthesize({ key, text }: Clip) {
    for (let attempt = 1; ; attempt++) {
      try {
        const result = await tts.synthesize(text);
        return { ...result, durationMs: result.durationMs ?? mp3DurationMs(result.audio) };
      } catch (error) {
        const code = error instanceof Error && "code" in error ? error.code : undefined;
        if (attempt === 3 || code === "TTS_NOT_CONFIGURED" || code === "TTS_INVALID_TEXT") throw ttsFailed(key, error);
      }
    }
  }

  async function persist(identity: ClipIdentity, item: Clip) {
    const findExisting = () => db.preparedAudio.findFirst({ where: identity, select: { storagePublicId: true } });
    if (await findExisting()) return;

    const { audio, format, durationMs } = await synthesize(item);
    const { publicId } = await storage.uploadPrivateRawAsset({
      buffer: audio,
      filename: "clip.mp3",
      mimeType: "audio/mpeg",
      folder: "viva-audio",
    });
    // Both the assignment index and the partial global index arbitrate concurrent writers.
    let count: number;
    try {
      ({ count } = await db.preparedAudio.createMany({
        data: { ...identity, text: item.text, format, storagePublicId: publicId, bytes: audio.length, durationMs, createdAt: now() },
        skipDuplicates: true,
      }));
    } catch (error) {
      // A lost write response can leave a committed row. Only delete if another row won.
      await findExisting().then(async existing => {
        if (existing && existing.storagePublicId !== publicId) await storage.deletePrivateRawAsset(publicId);
      }).catch(() => undefined);
      throw error;
    } finally {
      invalidate(identity.assignmentId);
    }
    if (count === 0) await storage.deletePrivateRawAsset(publicId);
  }

  async function persistWithSlot(identity: ClipIdentity, item: Clip) {
    if (active === CONCURRENCY) await new Promise<void>(resolve => waiting.push(resolve));
    else active++;
    try {
      return await persist(identity, item);
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  }

  function ensureClip(assignmentId: string | null, item: Clip) {
    const identity = { assignmentId, key: item.key, textHash: item.textHash, voiceId, modelId };
    const id = JSON.stringify([assignmentId, item.key, item.textHash]);
    const pending = preparing.get(id);
    if (pending) return pending;

    const task = persistWithSlot(identity, item).finally(() => preparing.delete(id));
    preparing.set(id, task);
    return task;
  }

  async function ensureClips(assignmentId: string | null, clips: Clip[]) {
    const results = await Promise.allSettled(clips.map(item => ensureClip(assignmentId, item)));
    const failure = results.find(result => result.status === "rejected");
    if (failure) throw failure.reason;
  }

  async function ensureGlobalPhrases() {
    await ensureClips(null, globalClips);
  }

  async function prepareAssignmentAudio({ assignmentId, guide }: { assignmentId: string; guide: TopicGuide }) {
    await ensureClips(assignmentId, assignmentClips(guide));
    invalidate(assignmentId);
  }

  async function downloadClips(assignmentId: string) {
    const assignment = await db.assignment.findUnique({ where: { id: assignmentId }, select: { topicGuide: true } });
    const guide = assignment?.topicGuide;
    const assignmentClipFilter = guide == null
      ? { key: { startsWith: "topic_opener:" }, textHash: { startsWith: profilePrefix } }
      : { OR: assignmentClips(topicGuideSchema.parse(guide)).map(({ key, textHash }) => ({ key, textHash })) };
    const expected = guide == null ? [] : [...globalClips, ...assignmentClips(topicGuideSchema.parse(guide))];
    const rows = await db.preparedAudio.findMany({
      where: {
        voiceId,
        modelId,
        OR: [
          { assignmentId: null, OR: globalClips.map(({ key, textHash }) => ({ key, textHash })) },
          { assignmentId, ...assignmentClipFilter },
        ],
      },
      select: { key: true, storagePublicId: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const selected = new Map<string, string>();
    for (const { key, storagePublicId } of rows) {
      if (!selected.has(key)) selected.set(key, storagePublicId);
    }
    const entries = await Promise.all(Array.from(selected, async ([key, publicId]) =>
      [key, await storage.download(publicId)] as const
    ));
    return { audio: new Map(entries), complete: expected.every(({ key }) => selected.has(key)) };
  }

  async function loadAssignmentAudio({ assignmentId }: { assignmentId: string }): Promise<Map<string, Buffer>> {
    const cached = cache.get(assignmentId);
    if (cached) {
      cache.delete(assignmentId);
      cache.set(assignmentId, cached);
      return new Map(cached);
    }

    let pending = loading.get(assignmentId);
    if (!pending) {
      const task = downloadClips(assignmentId)
        .then(({ audio, complete }) => {
          // Recordings that are still being made have to be found the next time.
          if (!complete || loading.get(assignmentId) !== task) return audio;
          cache.set(assignmentId, audio);
          if (cache.size > CACHE_SIZE) {
            const oldest = cache.keys().next();
            if (!oldest.done) cache.delete(oldest.value);
          }
          return audio;
        })
        .finally(() => {
          if (loading.get(assignmentId) === task) loading.delete(assignmentId);
        });
      loading.set(assignmentId, task);
      pending = task;
    }
    return new Map(await pending);
  }

  return { ensureGlobalPhrases, prepareAssignmentAudio, loadAssignmentAudio };
}

export const ensureGlobalPhrases = (deps: PreparedAudioDeps) => createPreparedAudioStore(deps).ensureGlobalPhrases;
export const prepareAssignmentAudio = (deps: PreparedAudioDeps) => createPreparedAudioStore(deps).prepareAssignmentAudio;
export const loadAssignmentAudio = (deps: PreparedAudioDeps) => createPreparedAudioStore(deps).loadAssignmentAudio;
