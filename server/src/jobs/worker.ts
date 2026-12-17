import { PgBoss } from "pg-boss";
import { config, databaseTimeouts, queueDatabaseUrl } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { EVALUATION_QUEUE, dispatchEvaluationOutbox } from "./outboxDispatcher.js";
import { reconcileAssetDeletions } from "../services/assetOperations.service.js";
import { deletePrivateRawAsset } from "../services/cloudinary.service.js";
import { createRecordingCleanup } from "../viva/recording/recordingCleanup.js";
import { prepareAssignment } from "../viva/jobs/prepareAssignment.default.js";
import { prepareOtherVoice } from "../viva/jobs/prepareOtherVoice.default.js";
import { prepareAssignmentRetryOptions } from "../viva/jobs/prepareAssignment.js";
import { markAttemptJob, markAttemptRetryOptions } from "../viva/jobs/markAttemptJob.js";
import { sweepAbandoned } from "../viva/jobs/sweepAbandoned.js";
import { sweepStalledPreparation } from "../viva/jobs/sweepStalledPreparation.js";
import { markAttempt } from "../viva/marking/markAttempt.default.js";
import { logSpeechSetup } from "../viva/audio/speechSetup.js";
import { VIVA_MARK_QUEUE, VIVA_PREPARE_QUEUE } from "../viva/queues.js";
import { reconcileStudentSlots } from "../viva/schedule/reconcileStudentSlots.default.js";

const boss = new PgBoss({ connectionString: queueDatabaseUrl(), ...databaseTimeouts });
const mark = markAttemptJob({ db: prisma, mark: markAttempt });
const sweep = sweepAbandoned({ db: prisma, boss });
const sweepPreparation = sweepStalledPreparation({ db: prisma, boss, now: () => new Date() });
const deleteOldRecordings = createRecordingCleanup({
  db: prisma, deleteFile: deletePrivateRawAsset, keepDays: config.VIVA_RECORDING_DAYS, now: () => new Date(),
});
let preparingVoice = false;
// A service without credits refuses every request, so leave it alone for a while after a failure.
const VOICE_RETRY_MS = 5 * 60_000;
let voiceRetryAt = 0;
let timer: ReturnType<typeof setInterval> | undefined;
let voiceTimer: ReturnType<typeof setInterval> | undefined;
let running: Promise<void> | undefined;
let stopping = false;

async function reconcile<T>(task: string, work: () => Promise<T>, hasChanges: (result: T) => boolean) {
  try {
    const result = await work();
    if (hasChanges(result)) console.info("Viva worker sweep", { task, result });
  } catch (error) {
    console.error("Viva worker sweep failed", { task, reason: error instanceof Error ? error.name : "unknown" });
  }
}

function tick() {
  if (running || stopping) return;
  running = (async () => {
    await Promise.all([
      reconcile("attempts", () => sweep({ now: new Date() }), result => result.abandoned + result.requeued > 0),
      reconcile("assets", reconcileAssetDeletions, result => result.scanned > 0),
      reconcile("student slots", reconcileStudentSlots, result => result.scheduled > 0),
      reconcile("preparation", sweepPreparation, count => count > 0),
      reconcile("recordings", deleteOldRecordings, result => result.deleted + result.failed > 0),
    ]);
    await reconcile("outbox", () => dispatchEvaluationOutbox(boss), count => count > 0);
  })().finally(() => { running = undefined; });
  return running;
}

/** It can take minutes, so it must not hold up the other sweeps. */
function prepareVoice() {
  if (preparingVoice || stopping || Date.now() < voiceRetryAt) return;
  preparingVoice = true;
  voiceRetryAt = Date.now() + VOICE_RETRY_MS;
  void reconcile("voice", async () => {
    const count = await prepareOtherVoice();
    voiceRetryAt = 0;
    return count;
  }, count => count > 0).finally(() => { preparingVoice = false; });
}

async function shutdown() {
  if (stopping) return;
  stopping = true;
  if (timer) clearInterval(timer);
  if (voiceTimer) clearInterval(voiceTimer);
  await running;
  await boss.stop({ graceful: true });
  await prisma.$disconnect();
}

async function main() {
  boss.on("error", error => console.error("Viva queue error", { reason: error instanceof Error ? error.name : "unknown" }));
  await boss.start();
  await boss.createQueue(VIVA_PREPARE_QUEUE, { ...prepareAssignmentRetryOptions, policy: "exclusive" });
  await boss.updateQueue(VIVA_PREPARE_QUEUE, prepareAssignmentRetryOptions);
  await boss.createQueue(VIVA_MARK_QUEUE, markAttemptRetryOptions);
  // The shared dispatcher still routes historical outbox events here. They age out without running the old engine.
  await boss.createQueue(EVALUATION_QUEUE, { retryLimit: 0, expireInSeconds: 330, retentionSeconds: 86_400 });
  if (config.VIVA_WORKER_PREPARES) await boss.work(VIVA_PREPARE_QUEUE, { batchSize: 1, includeMetadata: true }, async jobs => {
    for (const job of jobs) await prepareAssignment(job.data, {
      signal: job.signal,
      retryCount: job.retryCount,
      retryLimit: job.retryLimit,
    });
  });
  await boss.work<unknown>(VIVA_MARK_QUEUE, { batchSize: 1 }, async jobs => {
    for (const job of jobs) await mark(job.data);
  });
  await tick();
  if (stopping) return;
  timer = setInterval(() => { void tick(); }, 30_000);
  voiceTimer = setInterval(prepareVoice, 10_000);
  prepareVoice();
  logSpeechSetup(config, process.env, console);
  console.info("Viva worker ready");
}

process.on("SIGINT", () => { void shutdown().then(() => process.exit(0)); });
process.on("SIGTERM", () => { void shutdown().then(() => process.exit(0)); });
main().catch(async error => { console.error("Viva worker startup failed", { reason: error instanceof Error ? error.name : "unknown" }); await shutdown(); process.exitCode = 1; });
