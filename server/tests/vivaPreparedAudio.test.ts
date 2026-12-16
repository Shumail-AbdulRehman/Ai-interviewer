import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import type { Prisma } from "../src/generated/prisma/client.js";
import { PHRASES } from "../src/viva/audio/phrases.js";
import { createPreparedAudioStore, type PreparedAudioDeps } from "../src/viva/audio/preparedAudio.js";
import type { TopicGuide } from "../src/viva/contracts/topicGuide.js";
import { buildTopicGuide, withFollowUps } from "./vivaFixtures.js";

type Row = Prisma.PreparedAudioCreateManyInput & { id: string };
const guide = buildTopicGuide();
const firstTopic = guide.topics[0];
const firstKey = `topic_opener:${firstTopic.id}`;
const assignmentId = "assignment-1";

function matches(row: Row, where: Prisma.PreparedAudioWhereInput): boolean {
  const key = where.key;
  const prefix = typeof key === "object" ? key.startsWith : undefined;
  assert.ok(prefix === undefined || typeof prefix === "string");
  return (where.assignmentId === undefined || (row.assignmentId ?? null) === where.assignmentId)
    && (where.voiceId === undefined || row.voiceId === where.voiceId)
    && (where.modelId === undefined || row.modelId === where.modelId)
    && (typeof where.textHash !== "string" || row.textHash === where.textHash)
    && (typeof where.textHash !== "object" || row.textHash.startsWith(String(where.textHash.startsWith)))
    && (typeof key !== "string" || row.key === key)
    && (prefix === undefined || row.key.startsWith(prefix))
    && (!where.OR || where.OR.some(filter => matches(row, filter)));
}

function fixture() {
  const rows: Row[] = [];
  const assets = new Map<string, Buffer>();
  const assignmentGuides = new Map<string, TopicGuide>();
  const spoken: string[] = [];
  const downloads: string[] = [];
  let uploads = 0;
  let clock = 0;

  const deps: PreparedAudioDeps = {
    db: {
      assignment: {
        async findUnique({ where }) {
          const topicGuide = assignmentGuides.get(where.id);
          return topicGuide ? { topicGuide } : null;
        },
      },
      preparedAudio: {
        async findFirst({ where }) {
          return rows.find(row => matches(row, where)) ?? null;
        },
        async findMany({ where, orderBy }) {
          assert.deepEqual(orderBy, [{ createdAt: "desc" }, { id: "desc" }]);
          return rows.filter(row => matches(row, where)).reverse();
        },
        async createMany({ data, skipDuplicates }) {
          assert.equal(skipDuplicates, true);
          const { assignmentId = null, key, textHash, voiceId } = data;
          if (rows.some(row => matches(row, { assignmentId, key, textHash, voiceId }))) return { count: 0 };
          rows.push({ ...data, id: String(rows.length + 1) });
          return { count: 1 };
        },
      },
    },
    tts: {
      async synthesize(text) {
        spoken.push(text);
        return { audio: Buffer.from(text), format: "mp3_44100_64", durationMs: 350 };
      },
    },
    storage: {
      async uploadPrivateRawAsset({ buffer, filename, folder, mimeType }) {
        assert.equal(folder, "viva-audio");
        assert.equal(mimeType, "audio/mpeg");
        assert.match(filename, /\.mp3$/);
        const publicId = `${folder}/${++uploads}.mp3`;
        assets.set(publicId, buffer);
        return { publicId };
      },
      async download(publicId) {
        downloads.push(publicId);
        const audio = assets.get(publicId);
        assert.ok(audio);
        return audio;
      },
      async deletePrivateRawAsset(publicId) {
        assets.delete(publicId);
      },
    },
    voiceId: "voice-1",
    modelId: "model-1",
    now: () => new Date(++clock),
  };

  return { deps, rows, spoken, downloads, assets, assignmentGuides };
}

test("preparing the same guide twice synthesizes and uploads each topic only once", async () => {
  const { deps, rows, spoken, assets } = fixture();
  const { prepareAssignmentAudio } = createPreparedAudioStore(deps);
  await prepareAssignmentAudio({ assignmentId, guide });
  await prepareAssignmentAudio({ assignmentId, guide });

  assert.deepEqual(spoken, guide.topics.map(topic => topic.openingQuestion));
  assert.equal(rows.length, guide.topics.length);
  assert.equal(assets.size, rows.length);
  const stored = rows.find(row => row.key === firstKey);
  assert.ok(stored);
  assert.equal(stored.assignmentId, assignmentId);
  assert.match(stored.textHash, /^[0-9a-f]{64}:[0-9a-f]{64}$/);
  assert.equal(stored.voiceId, deps.voiceId);
  assert.equal(stored.modelId, deps.modelId);
  assert.equal(stored.format, "mp3_44100_64");
  assert.equal(stored.bytes, Buffer.byteLength(firstTopic.openingQuestion));
  assert.equal(stored.durationMs, 350);
});

test("prepared follow-ups are recorded once per point and language, and loaded for the interview", async () => {
  const { deps, rows, spoken, assignmentGuides } = fixture();
  const { prepareAssignmentAudio, loadAssignmentAudio } = createPreparedAudioStore(deps);
  const withPoints = withFollowUps(guide);
  assignmentGuides.set(assignmentId, withPoints);
  await prepareAssignmentAudio({ assignmentId, guide: withPoints });
  await prepareAssignmentAudio({ assignmentId, guide: withPoints });
  const points = withPoints.topics.flatMap(topic => topic.understandingPoints);
  assert.equal(spoken.length, withPoints.topics.length + 2 * points.length);
  assert.equal(rows.length, spoken.length);
  const clips = await loadAssignmentAudio({ assignmentId });
  for (const point of points) {
    assert.equal(clips.get(`point_follow_up:${point.id}`)?.toString(), point.followUp);
    assert.equal(clips.get(`point_follow_up_en:${point.id}`)?.toString(), point.followUpEnglish);
  }
});

test("every version of a first question is recorded in both languages", async () => {
  const { deps, assignmentGuides } = fixture();
  const { prepareAssignmentAudio, loadAssignmentAudio } = createPreparedAudioStore(deps);
  const [topic, ...rest] = guide.topics;
  const otherOpeners = [{ text: "Pehla sawal?", english: "First one?" }, { text: "Doosra sawal?", english: "Second one?" }];
  const versions = { topics: [{ ...topic, otherOpeners }, ...rest] };
  assignmentGuides.set(assignmentId, versions);
  await prepareAssignmentAudio({ assignmentId, guide: versions });
  const clips = await loadAssignmentAudio({ assignmentId });
  otherOpeners.forEach(({ text, english }, index) => {
    assert.equal(clips.get(`topic_opener:${topic.id}:${index + 1}`)?.toString(), text);
    assert.equal(clips.get(`topic_opener_en:${topic.id}:${index + 1}`)?.toString(), english);
  });
});

test("changing the model or a voice setting regenerates and selects both clip sets", async () => {
  const { deps, rows, downloads, spoken, assignmentGuides } = fixture();
  const settings = { stability: 0.5, similarity_boost: 0.75, style: 0, speed: 1 };
  const profiles = [
    { modelId: "old-model", voiceSettings: settings },
    { modelId: "new-model", voiceSettings: settings },
    { modelId: "new-model", voiceSettings: { ...settings, speed: 0.95 } },
  ];
  const clipCount = Object.keys(PHRASES).length + guide.topics.length;
  assignmentGuides.set(assignmentId, guide);

  for (const [index, profile] of profiles.entries()) {
    const store = createPreparedAudioStore({
      ...deps,
      tts: { ...deps.tts, voiceProfile: { ...profile, voiceId: deps.voiceId, languageCode: "ur" } },
    });
    assert.equal((await store.loadAssignmentAudio({ assignmentId })).size, 0);
    for (let repeat = 0; repeat < 2; repeat++) {
      await store.ensureGlobalPhrases();
      await store.prepareAssignmentAudio({ assignmentId, guide });
    }
    const newRows = rows.slice(index * clipCount);
    assert.equal(newRows.length, clipCount);
    assert.ok(newRows.every(row => row.modelId === profile.modelId));
    const audio = await store.loadAssignmentAudio({ assignmentId });
    assert.equal(audio.size, clipCount);
    assert.deepEqual(new Set(downloads.slice(index * clipCount)), new Set(newRows.map(row => row.storagePublicId)));
  }
  assert.equal(spoken.length, clipCount * profiles.length);
});

test("changed opener text creates one new row and revisiting a stored guide reuses its original clip", async () => {
  const { deps, rows, spoken, assignmentGuides } = fixture();
  const { prepareAssignmentAudio, loadAssignmentAudio } = createPreparedAudioStore(deps);
  const changed = structuredClone(guide);
  changed.topics[0].openingQuestion = "What happens when we delete a key?";

  assignmentGuides.set(assignmentId, guide);
  await prepareAssignmentAudio({ assignmentId, guide });
  assert.equal((await loadAssignmentAudio({ assignmentId })).get(firstKey)?.toString(), firstTopic.openingQuestion);
  assignmentGuides.set(assignmentId, changed);
  await prepareAssignmentAudio({ assignmentId, guide: changed });
  assert.equal((await loadAssignmentAudio({ assignmentId })).get(firstKey)?.toString(), changed.topics[0].openingQuestion);
  assert.equal(rows.length, guide.topics.length + 1);
  assert.deepEqual(rows.filter(row => row.key === firstKey).map(row => row.text), [
    firstTopic.openingQuestion,
    changed.topics[0].openingQuestion,
  ]);
  assignmentGuides.set(assignmentId, guide);
  await prepareAssignmentAudio({ assignmentId, guide });
  assert.equal((await loadAssignmentAudio({ assignmentId })).get(firstKey)?.toString(), firstTopic.openingQuestion);
  assert.equal(spoken.length, guide.topics.length + 1);
});

test("a provider failure is retried twice and reported without discarding successful clips", async () => {
  const { deps, rows, spoken } = fixture();
  const synthesize = deps.tts.synthesize;
  const failure = new Error("provider unavailable");
  let attempts = 0;
  deps.tts.synthesize = async text => {
    if (text === firstTopic.openingQuestion && ++attempts <= 3) throw failure;
    return synthesize(text);
  };
  const { prepareAssignmentAudio } = createPreparedAudioStore(deps);
  await assert.rejects(prepareAssignmentAudio({ assignmentId, guide }), {
    code: "TTS_FAILED",
    message: `Could not synthesize prepared audio for ${firstKey}.`,
    cause: failure,
  });
  assert.equal(attempts, 3);
  assert.equal(rows.length, guide.topics.length - 1);
  await prepareAssignmentAudio({ assignmentId, guide });
  assert.equal(attempts, 4);
  assert.equal(spoken.length, guide.topics.length);
});

test("global phrases are shared, idempotent and scoped to the configured voice", async () => {
  const { deps, rows, spoken } = fixture();
  const store = createPreparedAudioStore(deps);
  await store.ensureGlobalPhrases();
  await store.ensureGlobalPhrases();
  const otherVoice = createPreparedAudioStore({ ...deps, voiceId: "voice-2" });
  await otherVoice.ensureGlobalPhrases();

  const phraseCount = Object.keys(PHRASES).length;
  assert.equal(spoken.length, 2 * phraseCount);
  assert.equal(rows.length, 2 * phraseCount);
  assert.ok(rows.every(row => row.assignmentId === null));
  assert.deepEqual(new Set(rows.map(row => row.key)), new Set(Object.keys(PHRASES)));
  assert.equal((await otherVoice.loadAssignmentAudio({ assignmentId })).size, phraseCount);
});

test("loading returns the global phrases and assignment openers with one download per selected key", async () => {
  const { deps, downloads } = fixture();
  const store = createPreparedAudioStore(deps);
  await store.ensureGlobalPhrases();
  await store.prepareAssignmentAudio({ assignmentId, guide });
  const anotherGuide = structuredClone(guide);
  anotherGuide.topics[0].openingQuestion = "Tell me about collisions.";
  await store.prepareAssignmentAudio({ assignmentId: "another-assignment", guide: anotherGuide });

  const [first, second] = await Promise.all([
    store.loadAssignmentAudio({ assignmentId }),
    store.loadAssignmentAudio({ assignmentId }),
  ]);
  const expected = new Map([
    ...Object.entries(PHRASES).map(([key, text]) => [key, Buffer.from(text)] as const),
    ...guide.topics.map(topic => [`topic_opener:${topic.id}`, Buffer.from(topic.openingQuestion)] as const),
  ]);
  assert.deepEqual(first, expected);
  assert.deepEqual(second, expected);
  first.delete("greeting");
  assert.deepEqual(await store.loadAssignmentAudio({ assignmentId }), expected);
  assert.equal(downloads.length, expected.size);
  assert.equal(new Set(downloads).size, expected.size);
});

test("assignment audio cache keeps the most recently used 50 assignments", async () => {
  const { deps, downloads } = fixture();
  const { ensureGlobalPhrases, loadAssignmentAudio } = createPreparedAudioStore(deps);
  await ensureGlobalPhrases();
  const load = (id: number) => loadAssignmentAudio({ assignmentId: String(id) });
  for (let id = 0; id < 50; id++) await load(id);
  await load(0);
  await load(50);
  await load(0);
  assert.equal(downloads.length, 51 * Object.keys(PHRASES).length);
  await load(1);
  assert.equal(downloads.length, 52 * Object.keys(PHRASES).length);
});

test("a failed storage download is retried on the next load", async () => {
  const { deps } = fixture();
  const { ensureGlobalPhrases, loadAssignmentAudio } = createPreparedAudioStore(deps);
  await ensureGlobalPhrases();
  const download = deps.storage.download;
  let fail = true;
  deps.storage.download = async publicId => {
    if (fail) throw new Error("download unavailable");
    return download(publicId);
  };
  await assert.rejects(loadAssignmentAudio({ assignmentId }), /download unavailable/);
  fail = false;
  assert.equal((await loadAssignmentAudio({ assignmentId })).size, Object.keys(PHRASES).length);
});

test("overlapping preparation requests share a three-clip concurrency limit", async () => {
  const { deps, spoken } = fixture();
  const synthesize = deps.tts.synthesize;
  let active = 0;
  let peak = 0;
  deps.tts.synthesize = async text => {
    peak = Math.max(peak, ++active);
    await setImmediate();
    active--;
    return synthesize(text);
  };
  const store = createPreparedAudioStore(deps);
  await Promise.all([
    store.ensureGlobalPhrases(),
    store.prepareAssignmentAudio({ assignmentId, guide }),
    store.prepareAssignmentAudio({ assignmentId, guide }),
  ]);
  assert.equal(peak, 3);
  assert.equal(spoken.length, Object.keys(PHRASES).length + guide.topics.length);
});

test("independent writers keep the stored winner and delete surplus uploads", async () => {
  const { deps, rows, assets, spoken } = fixture();
  await Promise.all([
    createPreparedAudioStore(deps).ensureGlobalPhrases(),
    createPreparedAudioStore(deps).ensureGlobalPhrases(),
  ]);
  assert.equal(rows.length, Object.keys(PHRASES).length);
  assert.equal(assets.size, rows.length);
  assert.ok(spoken.length > rows.length);
  assert.ok(rows.every(row => assets.has(row.storagePublicId)));
});

test("retry after a lost insert response preserves the committed clip", async () => {
  const { deps, rows, spoken, assets } = fixture();
  const createMany = deps.db.preparedAudio.createMany;
  let loseResponse = true;
  deps.db.preparedAudio.createMany = async args => {
    const result = await createMany(args);
    if (loseResponse && args.data.key === firstKey) {
      loseResponse = false;
      throw new Error("insert response was lost");
    }
    return result;
  };
  const { prepareAssignmentAudio, loadAssignmentAudio } = createPreparedAudioStore(deps);
  await assert.rejects(prepareAssignmentAudio({ assignmentId, guide }), /insert response was lost/);
  await prepareAssignmentAudio({ assignmentId, guide });
  assert.equal(rows.length, guide.topics.length);
  assert.equal(spoken.length, guide.topics.length);
  assert.equal(assets.size, rows.length);
  assert.equal((await loadAssignmentAudio({ assignmentId })).get(firstKey)?.toString(), firstTopic.openingQuestion);
});

test("missing provider duration is computed from complete MP3 frames, excluding ID3 metadata", async () => {
  const { deps, rows } = fixture();
  const id3 = Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 1, 0]), Buffer.alloc(128)]);
  const unpadded = Buffer.alloc(208);
  unpadded.set([0xff, 0xfb, 0x50, 0x00]);
  const padded = Buffer.alloc(209);
  padded.set([0xff, 0xfb, 0x52, 0x00]);
  const audio = Buffer.concat([id3, unpadded, padded]);
  deps.tts.synthesize = async () => ({ audio, format: "mp3_44100_64", durationMs: null });
  await createPreparedAudioStore(deps).prepareAssignmentAudio({ assignmentId, guide });

  assert.equal(rows.length, guide.topics.length);
  assert.ok(rows.every(row => row.bytes === audio.length && row.durationMs === 52));
});
