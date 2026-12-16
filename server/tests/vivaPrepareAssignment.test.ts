import assert from "node:assert/strict";
import { test } from "node:test";
import { Prisma } from "../src/generated/prisma/client.js";
import { createPreparedAudioStore } from "../src/viva/audio/preparedAudio.js";
import { topicGuideSchema, type TopicGuide } from "../src/viva/contracts/topicGuide.js";
import { TopicGuideError } from "../src/viva/guide/generateTopicGuide.js";
import { createPrepareAssignment, prepareAssignmentRetryOptions, type PrepareAssignmentDeps } from "../src/viva/jobs/prepareAssignment.js";
import { buildTopicGuide } from "./vivaFixtures.js";

type Assignment = NonNullable<Awaited<ReturnType<PrepareAssignmentDeps["db"]["assignment"]["findUnique"]>>>;
type Update = Parameters<PrepareAssignmentDeps["db"]["assignment"]["updateMany"]>[0]["data"];
const payload = { assignmentId: "assignment-1" };
const publishedAt = new Date("2026-12-11T12:00:00Z");

function guideWithQuestionVariants() {
  return {
    topics: buildTopicGuide().topics.map(topic => ({
      ...topic,
      easierQuestion: `${topic.name} ki ek misaal kya hai?`,
      openerEnglish: `How would you explain ${topic.name}?`,
      easierQuestionEnglish: `What is an example of ${topic.name}?`,
    })),
  };
}

function setup(
  initial: Partial<Assignment> = {},
  overrides: Partial<PrepareAssignmentDeps> = {},
  afterWrite?: (data: Update) => void,
  guide: TopicGuide = buildTopicGuide(),
) {
  const row: Assignment = {
    title: "Hash tables",
    version: 2,
    prepareStatus: "PREPARING",
    prepareStep: "READ_PDF",
    prepareAttempts: 0,
    prepareError: null,
    topicGuide: null,
    minDurationMinutes: 5,
    maxDurationMinutes: 10,
    assets: [{ cloudinaryPublicId: "private-assignment.pdf" }],
    ...initial,
  };
  const steps: Array<[string, Assignment["prepareStep"]]> = [];
  const writes: Update[] = [];
  const logs: Array<Parameters<PrepareAssignmentDeps["logger"]["info"]>[1]> = [];
  const failures: Array<Parameters<PrepareAssignmentDeps["logger"]["error"]>[1]> = [];
  const pdf = Buffer.from("fake PDF bytes");
  let reads = 0;
  const publishStudents: PrepareAssignmentDeps["scheduleStudents"] = async ({ assignmentId, publish }) => {
    steps.push(["publish grants", row.prepareStep]);
    assert.equal(assignmentId, payload.assignmentId);
    assert.ok(publish);
    publish.signal?.throwIfAborted();
    await deps.db.assignment.updateMany({
      where: {
        id: assignmentId, prepareStatus: "PREPARING", prepareStep: "PUBLISH",
        version: publish.version, prepareAttempts: publish.prepareAttempts,
      },
      data: { prepareStep: "DONE", status: "PUBLISHED", publishedAt, prepareStatus: "READY", prepareError: Prisma.DbNull },
    });
    return { created: 2, skipped: 0 };
  };
  const deps: PrepareAssignmentDeps = {
    db: {
      assignment: {
        async findUnique({ where }) {
          assert.deepEqual(where, { id: payload.assignmentId });
          reads++;
          return { ...row };
        },
        async updateMany({ where, data }) {
          assert.equal(where.id, payload.assignmentId);
          assert.equal(where.prepareStatus, "PREPARING");
          if (where.version !== row.version || where.prepareStatus !== row.prepareStatus
            || where.prepareStep !== row.prepareStep || where.prepareAttempts !== row.prepareAttempts) {
            return { count: 0 };
          }
          writes.push(data);
          if (typeof data.prepareStep === "string") row.prepareStep = data.prepareStep;
          if (typeof data.prepareStatus === "string") row.prepareStatus = data.prepareStatus;
          if (data.prepareAttempts && typeof data.prepareAttempts === "object") {
            row.prepareAttempts += data.prepareAttempts.increment ?? 0;
          }
          if (data.topicGuide !== undefined) row.topicGuide = topicGuideSchema.parse(data.topicGuide);
          if (data.prepareError !== undefined) {
            row.prepareError = data.prepareError === Prisma.DbNull ? null : data.prepareError as Prisma.JsonValue;
          }
          afterWrite?.(data);
          return { count: 1 };
        },
      },
    },
    async downloadPdf(publicId) {
      steps.push(["download", row.prepareStep]);
      assert.equal(publicId, "private-assignment.pdf");
      return pdf;
    },
    async extractPages(buffer) {
      steps.push(["extract", row.prepareStep]);
      assert.equal(buffer, pdf);
      return [
        { num: 1, text: "Hash tables use keys." },
        { num: 2, text: "2. Collisions\nProbing resolves collisions." },
      ];
    },
    async generateTopicGuide(input) {
      steps.push(["guide", row.prepareStep]);
      assert.deepEqual(input, {
        sections: [
          { page: 1, section: "Page 1", text: "Hash tables use keys." },
          { page: 2, section: "2. Collisions", text: "2. Collisions\nProbing resolves collisions." },
        ],
        title: "Hash tables",
        minDurationMinutes: 5,
        maxDurationMinutes: 10,
        truncated: false,
      });
      return { guide, model: "guide-model", promptVersion: "guide-prompt", inputTruncated: false };
    },
    async ensureGlobalPhrases() {
      steps.push(["phrases", row.prepareStep]);
    },
    async prepareAssignmentAudio(input) {
      steps.push(["openers", row.prepareStep]);
      assert.deepEqual(input, { ...payload, guide });
    },
    scheduleStudents: publishStudents,
    now: () => publishedAt,
    logger: {
      info: (_message, step) => logs.push(step),
      error: (_message, failure) => failures.push(failure),
    },
    ...overrides,
  };
  return { handler: createPrepareAssignment(deps), row, steps, writes, logs, failures, publishStudents, get reads() { return reads; } };
}

test("prepares all five steps in order and publishes the guide and assignment", async () => {
  const { handler, row, steps, writes, logs } = setup({ prepareStep: null });
  await handler(payload);
  assert.deepEqual(steps, [
    ["download", "READ_PDF"], ["extract", "READ_PDF"], ["guide", "BUILD_GUIDE"],
    ["phrases", "MAKE_AUDIO"], ["openers", "MAKE_AUDIO"], ["publish grants", "PUBLISH"],
  ]);
  assert.deepEqual(writes.map(write => write.prepareStep), ["READ_PDF", "BUILD_GUIDE", "MAKE_AUDIO", "SCHEDULE", "PUBLISH", "DONE"]);
  assert.deepEqual(writes[2], {
    prepareStep: "MAKE_AUDIO",
    topicGuide: buildTopicGuide(),
    guideVersion: { increment: 1 },
    guideModel: "guide-model",
    guidePromptVersion: "guide-prompt",
  });
  assert.deepEqual(writes.at(-1), { prepareStep: "DONE", status: "PUBLISHED", publishedAt, prepareStatus: "READY", prepareError: Prisma.DbNull });
  assert.equal(row.prepareStatus, "READY");
  assert.deepEqual(logs, ["READ_PDF", "BUILD_GUIDE", "MAKE_AUDIO", "SCHEDULE", "PUBLISH"].map(step => ({
    ...payload, step, durationMs: 0,
  })));
});

test("resumes at MAKE_AUDIO using the persisted guide without downloading or generating again", async () => {
  const { handler, row, steps, writes } = setup({ prepareStep: "MAKE_AUDIO", topicGuide: buildTopicGuide() });
  await handler(payload);
  assert.deepEqual(steps, [["phrases", "MAKE_AUDIO"], ["openers", "MAKE_AUDIO"], ["publish grants", "PUBLISH"]]);
  assert.deepEqual(writes.map(write => write.prepareStep), ["SCHEDULE", "PUBLISH", "DONE"]);
  assert.equal(row.prepareStatus, "READY");
});

test("checkpoints both language variants and forwards them to audio preparation after retry", async () => {
  const guide = guideWithQuestionVariants();
  const failure = new Error("Lost database response");
  const run = setup({}, {}, data => {
    if (data.prepareStep === "MAKE_AUDIO") throw failure;
  }, guide);

  await assert.rejects(run.handler(payload), error => error === failure);
  assert.deepEqual(run.row.topicGuide, guide);
  await run.handler(payload);
  assert.deepEqual(run.steps.slice(-3), [
    ["phrases", "MAKE_AUDIO"], ["openers", "MAKE_AUDIO"], ["publish grants", "PUBLISH"],
  ]);
  assert.equal(run.steps.filter(([name]) => name === "guide").length, 1);
  assert.equal(run.row.prepareStatus, "READY");
});

test("caches prepared questions in both languages and skips unchanged clips", async () => {
  const guide = guideWithQuestionVariants();
  const rows: Prisma.PreparedAudioCreateManyInput[] = [];
  const synthesized: string[] = [];
  const expectedClips = new Map(guide.topics.flatMap(topic => [
    [`topic_opener:${topic.id}`, topic.openingQuestion],
    [`topic_easier:${topic.id}`, topic.easierQuestion],
    [`topic_opener_en:${topic.id}`, topic.openerEnglish],
    [`topic_easier_en:${topic.id}`, topic.easierQuestionEnglish],
  ] as const));
  const store = createPreparedAudioStore({
    db: {
      assignment: { async findUnique() { return { topicGuide: guide }; } },
      preparedAudio: {
        async findFirst({ where }) {
          return rows.find(row => row.assignmentId === where.assignmentId && row.key === where.key
            && row.textHash === where.textHash && row.voiceId === where.voiceId && row.modelId === where.modelId) ?? null;
        },
        async findMany({ where }) {
          assert.equal(where.modelId, "model-1");
          assert.equal(where.voiceId, "voice-1");
          assert.deepEqual(where.OR?.find(filter => filter.assignmentId === payload.assignmentId)?.OR,
            [...expectedClips.keys()].map(key => ({ key, textHash: rows.find(row => row.key === key)?.textHash })));
          return rows;
        },
        async createMany({ data }) {
          rows.push(data);
          return { count: 1 };
        },
      },
    },
    tts: {
      async synthesize(text) {
        synthesized.push(text);
        return { audio: Buffer.from(text), format: "mp3_44100_64", durationMs: 300 };
      },
    },
    storage: {
      async uploadPrivateRawAsset({ buffer }) { return { publicId: buffer.toString() }; },
      async download(publicId) { return Buffer.from(publicId); },
      async deletePrivateRawAsset() {},
    },
    voiceId: "voice-1",
    modelId: "model-1",
    now: () => publishedAt,
  });
  const expected = [...expectedClips.values()].sort();

  const run = setup({}, { prepareAssignmentAudio: store.prepareAssignmentAudio }, undefined, guide);
  await run.handler(payload);
  assert.equal(run.row.prepareStatus, "READY");
  await store.prepareAssignmentAudio({ ...payload, guide });

  assert.deepEqual(synthesized.sort(), expected);
  assert.deepEqual(rows.map(row => row.text).sort(), expected);
  assert.deepEqual(new Map(rows.map(({ key, text }) => [key, text])), expectedClips);
  assert.ok(rows.every(row => /^[a-f0-9]{64}:[a-f0-9]{64}$/u.test(row.textHash)));
  assert.deepEqual(await store.loadAssignmentAudio(payload),
    new Map([...expectedClips].map(([key, text]) => [key, Buffer.from(text)])));
});

test("a guide failure retries twice and records GUIDE_INVALID on the third failure", async () => {
  const reason = "topics.1.openingQuestion: Ask one neutral question.";
  const validationIssues = [["topics.0.source: Use a supplied citation."], [reason]];
  const failure = new TopicGuideError(validationIssues);
  failure.message = "Provider details and private PDF contents";
  const { handler, row, logs, writes, failures } = setup({
    prepareStep: "BUILD_GUIDE",
  }, { async generateTopicGuide() { throw failure; } });

  for (const attempt of [1, 2]) {
    await assert.rejects(handler(payload), error => error === failure);
    assert.equal(row.prepareStatus, "PREPARING");
    assert.equal(row.prepareAttempts, attempt);
    assert.deepEqual(writes.at(-1), {
      prepareAttempts: { increment: 1 },
      prepareError: { code: "GUIDE_INVALID", message: "Could not generate a valid topic guide. Please try again.", reason },
    });
  }
  await handler(payload);
  assert.equal(row.prepareStatus, "FAILED");
  assert.equal(row.prepareStep, "BUILD_GUIDE");
  assert.equal(row.prepareAttempts, 3);
  assert.deepEqual(writes.at(-1)?.prepareError, {
    code: "GUIDE_INVALID", message: "Could not generate a valid topic guide. Please try again.", reason,
  });
  assert.deepEqual(logs.map(log => log.step), ["READ_PDF", "BUILD_GUIDE", "READ_PDF", "BUILD_GUIDE", "READ_PDF", "BUILD_GUIDE"]);
  assert.deepEqual(failures, [1, 2, 3].map(attempt => ({
    ...payload, step: "BUILD_GUIDE", attempt, code: "GUIDE_INVALID", validationIssues,
  })));
  assert.doesNotMatch(JSON.stringify({ logs, failures, writes }), /private PDF contents/);
});

test("a grant write failure retries at PUBLISH without rebuilding prepared materials", async () => {
  const failure = new Error("Could not persist grants.");
  let deliveries = 0;
  const run = setup({
    prepareStep: "SCHEDULE", topicGuide: buildTopicGuide(),
  }, { async scheduleStudents(input) {
    if (++deliveries === 1) throw failure;
    return run.publishStudents(input);
  } });
  await assert.rejects(run.handler(payload), error => error === failure);
  assert.equal(run.row.prepareStatus, "PREPARING");
  assert.equal(run.row.prepareStep, "PUBLISH");
  assert.equal(run.row.prepareAttempts, 1);
  assert.deepEqual(run.writes.at(-1)?.prepareError, {
    code: "UNKNOWN", message: "Could not prepare the interview. Please try again.",
  });
  await run.handler(payload);
  assert.equal(run.row.prepareStatus, "READY");
  assert.equal(run.row.prepareError, null);
  assert.deepEqual(run.steps, [["publish grants", "PUBLISH"]]);
});

test("an assignment that is already READY does no work", async () => {
  const run = setup({ prepareStatus: "READY", prepareStep: "DONE", topicGuide: buildTopicGuide() });
  await run.handler(payload);
  assert.equal(run.reads, 1);
  assert.deepEqual([run.steps, run.writes, run.logs], [[], [], []]);
});

test("blank pages fail immediately with PDF_NO_TEXT", async () => {
  const { handler, row, writes, logs } = setup({}, {
    async extractPages() { return [{ num: 1, text: " \n" }, { num: 2, text: "" }]; },
  });
  await handler(payload);
  assert.equal(row.prepareStatus, "FAILED");
  assert.equal(row.prepareStep, "READ_PDF");
  assert.equal(row.prepareAttempts, 1);
  assert.deepEqual(writes.at(-1)?.prepareError, {
    code: "PDF_NO_TEXT", message: "This PDF has too little selectable text. Upload a text-based PDF.",
  });
  assert.deepEqual(logs.map(log => log.step), ["READ_PDF"]);
});

test("resumes at PUBLISH and delegates publication and grants together", async () => {
  const { handler, row, steps, writes } = setup({ prepareStep: "PUBLISH", topicGuide: buildTopicGuide() });
  await handler(payload);
  assert.deepEqual(steps, [["publish grants", "PUBLISH"]]);
  assert.deepEqual(writes, [{ prepareStep: "DONE", status: "PUBLISHED", publishedAt, prepareStatus: "READY", prepareError: Prisma.DbNull }]);
  assert.equal(row.prepareStatus, "READY");
});

test("audio provider failures and unexpected errors use safe terminal messages", async () => {
  for (const [code, message] of [
    ["TTS_FAILED", "Could not prepare the interview audio. Please try again."],
    ["UNKNOWN", "Could not prepare the interview. Please try again."],
  ]) {
    const failure = Object.assign(new Error("Private provider details"), { code: code === "UNKNOWN" ? "OTHER" : code });
    const { handler, row, steps, writes } = setup({
      prepareStep: "MAKE_AUDIO", prepareAttempts: 2, topicGuide: buildTopicGuide(),
    }, { async ensureGlobalPhrases() { throw failure; } });
    await handler(payload);
    assert.equal(row.prepareStatus, "FAILED");
    assert.deepEqual(steps, []);
    assert.deepEqual(writes.at(-1)?.prepareError, { code, message });
  }
});

test("concurrent duplicate deliveries in one handler do not repeat work", async () => {
  const gate = Promise.withResolvers<void>();
  const run = setup({ prepareStep: "SCHEDULE" }, {
    async scheduleStudents(input) {
      await gate.promise;
      return run.publishStudents(input);
    },
  });
  const first = run.handler(payload);
  await run.handler(payload);
  assert.equal(run.reads, 1);
  gate.resolve();
  await first;
  assert.deepEqual(run.writes.map(write => write.prepareStep), ["PUBLISH", "DONE"]);
});

test("a stale job cannot publish after the preparation version changes", async () => {
  const run = setup({ prepareStep: "SCHEDULE" }, {
    async scheduleStudents(input) {
      run.row.version++;
      return run.publishStudents(input);
    },
  });
  await run.handler(payload);
  assert.deepEqual(run.writes, [{ prepareStep: "PUBLISH" }]);
  assert.equal(run.row.prepareStep, "PUBLISH");
});

test("a lost checkpoint response retries and resumes from the committed step", async () => {
  const failure = new Error("Lost database response");
  const run = setup({}, {}, data => {
    if (data.prepareStep === "MAKE_AUDIO") throw failure;
  });
  await assert.rejects(run.handler(payload), error => error === failure);
  assert.equal(run.row.prepareStep, "MAKE_AUDIO");
  assert.equal(run.row.prepareAttempts, 0);

  await run.handler(payload);
  assert.equal(run.row.prepareStatus, "READY");
  assert.equal(run.steps.filter(([name]) => name === "guide").length, 1);
});

test("a successful checkpoint clears the stored retry reason", async () => {
  const run = setup({
    prepareStep: "BUILD_GUIDE",
    prepareAttempts: 1,
    prepareError: { code: "GUIDE_INVALID", message: "Could not generate a valid topic guide." },
  });
  await run.handler(payload);
  assert.equal(run.writes[0].prepareError, Prisma.DbNull);
  assert.equal(run.row.prepareError, null);
  assert.equal(run.row.prepareStatus, "READY");
});

test("an expired delivery cannot advance preparation or block the next delivery", async () => {
  const gate = Promise.withResolvers<void>();
  let deliveries = 0;
  const run = setup({ prepareStep: "SCHEDULE" }, {
    async scheduleStudents(input) {
      if (++deliveries === 1) await gate.promise;
      return run.publishStudents(input);
    },
  });
  const first = new AbortController();
  const delivery = run.handler(payload, { signal: first.signal, retryCount: 0, retryLimit: 2 });
  await new Promise<void>(resolve => setImmediate(resolve));
  first.abort();
  await run.handler(payload, { signal: new AbortController().signal, retryCount: 1, retryLimit: 2 });
  gate.resolve();
  await assert.rejects(delivery, { name: "AbortError" });
  assert.equal(deliveries, 2);
  assert.equal(run.row.prepareStatus, "READY");
  assert.equal(run.row.prepareError, null);
});

test("the final queue delivery records failure even if earlier deliveries never recorded an attempt", async () => {
  const run = setup({ prepareStep: "BUILD_GUIDE" }, {
    async generateTopicGuide() { throw new Error("Private failure"); },
  });
  await run.handler(payload, { signal: new AbortController().signal, retryCount: 2, retryLimit: 2 });
  assert.equal(run.row.prepareAttempts, 1);
  assert.equal(run.row.prepareStatus, "FAILED");
  assert.deepEqual(run.row.prepareError, { code: "UNKNOWN", message: "Could not prepare the interview. Please try again." });
});

test("preparation expiry allows the guide step while heartbeats detect a stopped worker sooner", () => {
  assert.ok(prepareAssignmentRetryOptions.expireInSeconds > 75 + 30);
  assert.ok(prepareAssignmentRetryOptions.heartbeatSeconds >= 10);
  assert.ok(prepareAssignmentRetryOptions.heartbeatSeconds < prepareAssignmentRetryOptions.expireInSeconds);
});
