import express from "express";
import cors from "cors";
import { PgBoss } from "pg-boss";
import { databaseTimeouts, config, clientOrigins, queueDatabaseUrl } from "./config/env.js";
import { cvRouter } from "./routes/cv.route.js";
import userRouter from "./routes/user.route.js";
import { classroomRouter } from "./routes/classroom.route.js";
import { vivaAssignmentRouter } from "./routes/vivaAssignment.route.js";
import { teacherResultsRouter } from "./routes/teacherResults.route.js";
import { attemptReportRouter } from "./routes/attemptReport.route.js";
import { studentVivaRouter } from "./routes/studentViva.route.js";
import { prisma } from "./lib/prisma.js";
import { requestContext } from "./middlewares/operational.middleware.js";
import type { PrepareQueueSender } from "./viva/assignments/createAssignment.js";

const sendPrepare: PrepareQueueSender = async (queue, payload) => {
  const boss = new PgBoss({
    connectionString: queueDatabaseUrl(),
    ...databaseTimeouts,
    connectionTimeoutMillis: 5_000,
    max: 1,
    migrate: false,
    schedule: false,
    supervise: false,
    useListenNotify: false,
  });
  const logQueueError = () => console.error("Viva preparation queue error");
  boss.on("error", logQueueError);
  try {
    await boss.start();
    return await boss.send(queue, payload, { singletonKey: payload.assignmentId });
  } finally {
    await boss.stop({ graceful: false }).catch(logQueueError);
  }
};

async function createVivaRouter() {
  const routers = await Promise.all([
    vivaAssignmentRouter(sendPrepare), teacherResultsRouter(), attemptReportRouter(), studentVivaRouter(),
  ]);
  return express.Router().use(...routers);
}

export function createApp(buildVivaRouter: () => express.Router | Promise<express.Router> = createVivaRouter) {
  const app = express();
  app.disable("x-powered-by");
  app.use(requestContext);
  app.use(express.json({ limit: "64kb" }));
  app.use(cors({ origin: clientOrigins, credentials: true }));
  app.get("/health/live", (_req, res) => res.json({ status: "ok" }));
  app.get("/health/ready", async (_req, res) => {
    try { await prisma.$queryRaw`SELECT 1`; res.json({ status: "ready" }); }
    catch { res.status(503).json({ status: "unavailable", code: "DATABASE_UNAVAILABLE" }); }
  });
  if (config.ENABLE_LEGACY_CV) app.use("/api/interview", cvRouter);
  app.use("/api/user", userRouter);
  let vivaRouter: Promise<express.Router> | undefined;
  app.use("/api", async (req, res, next) => {
    vivaRouter ??= Promise.resolve(buildVivaRouter()).catch(error => {
      vivaRouter = undefined;
      throw error;
    });
    const router = await vivaRouter;
    router(req, res, next);
  });
  app.use("/api/classrooms", classroomRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (res.headersSent) return;
    if (error instanceof SyntaxError) { res.status(400).json({ error: "Invalid JSON request.", code: "INVALID_JSON" }); return; }
    res.status(500).json({ error: "Unexpected server error.", code: "INTERNAL_ERROR" });
  });
  return app;
}
