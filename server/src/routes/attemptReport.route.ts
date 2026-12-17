import { Router, type RequestHandler } from "express";
import { createAttemptReportController } from "../controllers/attemptReport.controller.js";
import { config } from "../config/env.js";
import { createRecordingAccess } from "../viva/recording/recordingAccess.js";
import { createAttemptReportService, type AttemptReportService } from "../viva/results/teacherActions.js";

export function createAttemptReportRouter({ auth, service }: { auth: RequestHandler; service: AttemptReportService }) {
  const router = Router();
  const controller = createAttemptReportController(service);
  router.get("/viva-attempts/:attemptId/report", auth, controller.report);
  router.get("/viva-attempts/:attemptId/recording", auth, controller.recording);
  router.get("/viva-attempts/:attemptId/recording/:pieceId", auth, controller.recordingPiece);
  router.post("/viva-attempts/:attemptId/score", auth, controller.score);
  router.post("/viva-attempts/:attemptId/review/resolve", auth, controller.resolve);
  router.post("/viva-assignments/:assignmentId/retakes", auth, controller.retakes);
  router.post("/viva-attempts/:attemptId/mark/retry", auth, controller.retry);
  return router;
}

export async function attemptReportRouter() {
  const [{ prisma }, { authMiddleware }, { requireClassroomTeacher, isForbidden }, { downloadPrivateRawAsset }] = await Promise.all([
    import("../lib/prisma.js"),
    import("../middlewares/auth.middleware.js"),
    import("../middlewares/authorization.middleware.js"),
    import("../services/cloudinary.service.js"),
  ]);
  const service = createAttemptReportService({
    db: prisma,
    recordings: createRecordingAccess({ db: prisma, download: downloadPrivateRawAsset, keepDays: config.VIVA_RECORDING_DAYS }),
    now: () => new Date(),
    async canTeach(classroomId, userId) {
      try {
        await requireClassroomTeacher(classroomId, userId);
        return true;
      } catch (error) {
        if (isForbidden(error)) return false;
        throw error;
      }
    },
  });
  return createAttemptReportRouter({ auth: authMiddleware, service });
}
