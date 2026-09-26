import express from "express";
import cors from "cors";
import { config, clientOrigins } from "./config/env.js";
import { cvRouter } from "./routes/cv.route.js";
import userRouter from "./routes/user.route.js";
import { classroomRouter } from "./routes/classroom.route.js";
import { assignmentRouter } from "./routes/assignment.route.js";
import { studentRouter } from "./routes/student.route.js";
import { resultRouter } from "./routes/result.route.js";
import { prisma } from "./lib/prisma.js";
import { requestContext } from "./middlewares/operational.middleware.js";

export function createApp() {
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
  app.use("/api/classrooms", classroomRouter);
  app.use("/api", assignmentRouter);
  app.use("/api/student", studentRouter);
  app.use("/api", resultRouter);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (res.headersSent) return;
    if (error instanceof SyntaxError) { res.status(400).json({ error: "Invalid JSON request.", code: "INVALID_JSON" }); return; }
    res.status(500).json({ error: "Unexpected server error.", code: "INTERNAL_ERROR" });
  });
  return app;
}
