import type { RequestHandler, Response } from "express";
import { z } from "zod";
import type { AuthRequest } from "../middlewares/auth.middleware.js";
import { parseOrRespond } from "../schemas/platform.schema.js";
import type { JoinInterviewResponse, StudentInterviews } from "../viva/contracts/dto.js";
import { StudentJoinError, type JoinInterview } from "../viva/student/joinInterview.js";

const joinParams = z.object({ assignmentId: z.string().min(1) });

function requireStudent(req: AuthRequest, res: Response) {
  if (!req.user) {
    res.status(401).json({ code: "UNAUTHORIZED", error: "Please sign in." });
    return;
  }
  if (req.user.accountRole !== "STUDENT") {
    res.status(403).json({ code: "STUDENT_ACCOUNT_REQUIRED", error: "Student account required." });
    return;
  }
  return req.user.id;
}

export function createStudentVivaController({ list, join }: {
  list(studentId: string): Promise<StudentInterviews>;
  join: JoinInterview;
}) {
  const listInterviews: RequestHandler = async (req: AuthRequest, res) => {
    const studentId = requireStudent(req, res);
    if (studentId) res.json(await list(studentId));
  };
  const joinInterview: RequestHandler = async (req: AuthRequest, res: Response<JoinInterviewResponse | {
    code: string;
    error: string;
  }>, next) => {
    const studentId = requireStudent(req, res);
    if (!studentId) return;
    const parsed = parseOrRespond(joinParams, req.params);
    if ("error" in parsed) {
      res.status(400).json({ code: "VALIDATION_ERROR", error: parsed.error });
      return;
    }
    try {
      const result = await join({ ...parsed.data, studentId });
      res.setHeader("Cache-Control", "no-store");
      res.json(result);
    } catch (error) {
      if (error instanceof StudentJoinError) {
        res.status(error.httpStatus).json({ code: error.code, error: error.message });
      } else {
        next(error);
      }
    }
  };
  return { listInterviews, joinInterview };
}
