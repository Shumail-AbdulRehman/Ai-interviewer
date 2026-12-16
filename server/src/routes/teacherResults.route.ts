import { Router, type RequestHandler } from "express";
import { createTeacherResultsController } from "../controllers/teacherResults.controller.js";
import { createTeacherResultsService, type TeacherResultsService } from "../viva/results/teacherHome.js";

export function createTeacherResultsRouter({ auth, service }: { auth: RequestHandler; service: TeacherResultsService }) {
  const router = Router();
  const controller = createTeacherResultsController(service);
  router.get("/teacher/courses", auth, controller.courses);
  router.get("/teacher/courses/:classroomId", auth, controller.course);
  router.get("/teacher/home", auth, controller.home);
  router.get("/viva-assignments/:id/class", auth, controller.classView);
  router.get("/viva-assignments/:id/topics", auth, controller.topics);
  return router;
}

export async function teacherResultsRouter() {
  const [{ prisma }, { authMiddleware }, { requireClassroomTeacher, isForbidden }] = await Promise.all([
    import("../lib/prisma.js"),
    import("../middlewares/auth.middleware.js"),
    import("../middlewares/authorization.middleware.js"),
  ]);
  const service = createTeacherResultsService({
    db: prisma,
    now: () => new Date(),
    timeZone: process.env.VIVA_TIMEZONE ?? "Asia/Karachi",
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
  return createTeacherResultsRouter({ auth: authMiddleware, service });
}
