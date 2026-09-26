import "dotenv/config";
import { PgBoss } from "pg-boss";
import { prisma } from "../lib/prisma.js";
import { EVALUATION_QUEUE, dispatchEvaluationOutbox } from "./outboxDispatcher.js";
import { processEvaluationJob } from "./evaluation.worker.js";
import { reconcileEvaluationJobs } from "./reconciliation.js";
import { reconcileAttemptLifecycle } from "./attemptReconciliation.js";
import { reconcileAssetDeletions } from "../services/assetOperations.service.js";

const connectionString = process.env.QUEUE_DATABASE_URL ?? process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) throw new Error("QUEUE_DATABASE_URL, DIRECT_URL, or DATABASE_URL is required for evaluation worker.");
const boss = new PgBoss(connectionString);
let timer: ReturnType<typeof setInterval> | undefined;
let running = false;
let stopping = false;

async function tick() {
  if (running || stopping) return;
  running = true;
  try {
    const attempts = await reconcileAttemptLifecycle();
    const recovery = await reconcileEvaluationJobs();
    const assets = await reconcileAssetDeletions();
    const dispatched = await dispatchEvaluationOutbox(boss);
    if (Object.values(attempts).some(Boolean) || recovery.recovered || recovery.redispatched || assets.scanned || dispatched) console.info("Evaluation worker sweep", { attempts, ...recovery, assets, dispatched });
  } catch (error) {
    console.error("Evaluation worker sweep failed", { code: "SWEEP_FAILED", reason: error instanceof Error ? error.name : "unknown" });
  } finally { running = false; }
}

async function shutdown() {
  if (stopping) return;
  stopping = true;
  if (timer) clearInterval(timer);
  await boss.stop({ graceful: true });
  await prisma.$disconnect();
}

async function main() {
  boss.on("error", error => console.error("Evaluation queue error", { code: "QUEUE_ERROR", reason: error instanceof Error ? error.name : "unknown" }));
  await boss.start();
  await boss.createQueue(EVALUATION_QUEUE, { retryLimit: 0, expireInSeconds: 330, retentionSeconds: 86_400 });
  await boss.work<{ attemptId: string; generation: number }>(EVALUATION_QUEUE, { batchSize: 1 }, async jobs => {
    for (const job of jobs) {
      const { attemptId, generation } = job.data;
      if (typeof attemptId !== "string" || !Number.isInteger(generation)) continue;
      try { await processEvaluationJob(attemptId, generation); }
      catch (error) { console.error("Evaluation job failed unexpectedly", { jobId: job.id, code: "WORKER_ERROR", reason: error instanceof Error ? error.name : "unknown" }); throw error; }
    }
  });
  await tick();
  timer = setInterval(() => { void tick(); }, 30_000);
  console.info("Evaluation worker ready");
}

process.on("SIGINT", () => { void shutdown().then(() => process.exit(0)); });
process.on("SIGTERM", () => { void shutdown().then(() => process.exit(0)); });
main().catch(async error => { console.error("Evaluation worker startup failed", { reason: error instanceof Error ? error.name : "unknown" }); await shutdown(); process.exitCode = 1; });
