import { Router, type RequestHandler } from "express";
import { createAttemptReportController } from "../controllers/attemptReport.controller.js";
import { createAttemptReportService, type AttemptReportService } from "../viva/results/teacherActions.js";

export function createAttemptReportRouter({ auth, service }: { auth: RequestHandler; service: AttemptReportService }) {
  const router = Router();
  const controller = createAttemptReportController(service);
  router.get("/viva-attempts/:attemptId/report", auth, controller.report);
  router.post("/viva-attempts/:attemptId/score", auth, controller.score);
  router.post("/viva-attempts/:attemptId/review/resolve", auth, controller.resolve);
  router.post("/viva-assignments/:assignmentId/retakes", auth, controller.retakes);
  router.post("/viva-attempts/:attemptId/mark/retry", auth, controller.retry);
  return router;
}

export async function attemptReportRouter() {
  const [{ prisma }, { authMiddleware }, { requireClassroomTeacher, isForbidden }] = await Promise.all([
    import("../lib/prisma.js"),
    import("../middlewares/auth.middleware.js"),
    import("../middlewares/authorization.middleware.js"),
  ]);
  const service = createAttemptReportService({
    db: prisma,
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
