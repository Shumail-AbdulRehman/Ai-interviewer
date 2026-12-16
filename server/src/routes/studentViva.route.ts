import { Router, type RequestHandler } from "express";
import { createStudentVivaController } from "../controllers/studentViva.controller.js";
import { userRateLimit } from "../middlewares/operational.middleware.js";
import { createJoinInterview, StudentJoinError } from "../viva/student/joinInterview.js";
import { createStudentInterviews } from "../viva/student/studentInterviews.js";

export function createStudentVivaRouter({ auth, list, join }: {
  auth: RequestHandler;
} & Parameters<typeof createStudentVivaController>[0]) {
  const router = Router();
  const controller = createStudentVivaController({ list, join });
  router.get("/student/viva", auth, controller.listInterviews);
  router.post("/student/viva/:assignmentId/join", auth,
    userRateLimit({ name: "student-viva-join", limit: 10, windowMs: 60_000 }), controller.joinInterview);
  return router;
}

export async function studentVivaRouter() {
  const [{ prisma }, { authMiddleware }, reservation, { issueInterviewTicket }] = await Promise.all([
    import("../lib/prisma.js"),
    import("../middlewares/auth.middleware.js"),
    import("../services/attemptReservation.service.js"),
    import("../services/interviewTicket.service.js"),
  ]);
  const now = () => new Date();
  return createStudentVivaRouter({
    auth: authMiddleware,
    list: createStudentInterviews({ db: prisma, now }),
    join: createJoinInterview({
      db: prisma,
      now,
      issueInterviewTicket,
      async reserveAssignmentAttempt(assignmentId, studentId, currentTime) {
        try {
          return await reservation.reserveAssignmentAttempt(assignmentId, studentId, currentTime);
        } catch (error) {
          if (error instanceof reservation.AttemptPolicyError) {
            throw new StudentJoinError(error.code, error.message, error.httpStatus);
          }
          throw error;
        }
      },
    }),
  });
}
