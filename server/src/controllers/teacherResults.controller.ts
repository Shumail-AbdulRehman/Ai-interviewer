import type { RequestHandler } from "express";
import { z } from "zod";
import type { AuthRequest } from "../middlewares/auth.middleware.js";
import { parseOrRespond } from "../schemas/platform.schema.js";
import { teacherCourseParamsSchema } from "../viva/contracts/courseDto.js";
import { teacherHomeQuerySchema } from "../viva/contracts/dto.js";
import { TeacherResultsError, type TeacherResultsService } from "../viva/results/teacherHome.js";

const assignmentParams = z.object({ id: z.string().min(1) });
const errorStatuses: Record<TeacherResultsError["code"], number> = {
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  TOPICS_UNAVAILABLE: 409,
};

function read<P>(
  source: "query" | "params",
  schema: z.ZodType<P>,
  action: (params: P, userId: string) => Promise<unknown>,
): RequestHandler {
  return async (req: AuthRequest, res, next) => {
    if (!req.user) {
      res.status(401).json({ code: "UNAUTHORIZED", error: "Please sign in." });
      return;
    }
    const parsed = parseOrRespond(schema, req[source]);
    if ("error" in parsed) {
      res.status(400).json({ code: "VALIDATION_ERROR", error: parsed.error });
      return;
    }
    try {
      res.json(await action(parsed.data, req.user.id));
    } catch (error) {
      if (error instanceof TeacherResultsError) {
        res.status(errorStatuses[error.code]).json({ code: error.code, error: error.message });
      } else {
        next(error);
      }
    }
  };
}

export function createTeacherResultsController(service: TeacherResultsService) {
  return {
    courses: read("query", z.object({}), (_query, userId) => service.getCourses({ userId })),
    course: read("params", teacherCourseParamsSchema, ({ classroomId }, userId) => service.getCourse({ classroomId, userId })),
    home: read("query", teacherHomeQuerySchema, ({ classroomId }, userId) => service.getHome({ classroomId, userId })),
    classView: read("params", assignmentParams, ({ id }, userId) => service.getClass({ assignmentId: id, userId })),
    topics: read("params", assignmentParams, ({ id }, userId) => service.getTopics({ assignmentId: id, userId })),
  };
}
