import type { Request, RequestHandler, Response } from "express";
import { z } from "zod";
import type { AuthRequest } from "../middlewares/auth.middleware.js";
import { parseOrRespond } from "../schemas/platform.schema.js";
import { setScoreBodySchema } from "../viva/contracts/dto.js";
import { InvalidRetakeDeadlineError, retakesBodySchema } from "../viva/results/retakes.js";
import { AttemptReportError, type AttemptReportService } from "../viva/results/teacherActions.js";

const idSchema = z.string().min(1);
const errorStatuses: Record<AttemptReportError["code"], number> = {
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  NO_EVALUATION: 409,
  NOT_FAILED: 409,
};

function handle<T>(
  param: "attemptId" | "assignmentId",
  action: (id: string, userId: string, body: unknown, params: Request["params"]) => Promise<T>,
  { validationStatus = 422, respond = (res, result) => { res.json(result); } }: {
    validationStatus?: number; respond?(res: Response, result: T): void;
  } = {},
): RequestHandler {
  return async (req: AuthRequest, res, next) => {
    if (!req.user) {
      res.status(401).json({ code: "UNAUTHORIZED", error: "Please sign in." });
      return;
    }
    if (req.user.accountRole !== "TEACHER") {
      res.status(403).json({ code: "FORBIDDEN", error: "Teacher access required." });
      return;
    }
    const id = parseOrRespond(idSchema, req.params[param]);
    if ("error" in id) {
      res.status(400).json({ code: "VALIDATION_ERROR", error: id.error });
      return;
    }
    try {
      const result = await action(id.data, req.user.id, req.body, req.params);
      if (result === undefined) res.status(204).end();
      else respond(res, result);
    } catch (error) {
      if (error instanceof AttemptReportError) {
        res.status(errorStatuses[error.code]).json({ code: error.code, error: error.message });
      } else if (error instanceof InvalidRetakeDeadlineError) {
        res.status(400).json({ code: "VALIDATION_ERROR", error: error.message });
      } else if (error instanceof z.ZodError) {
        res.status(validationStatus).json({ code: "VALIDATION_ERROR", error: error.issues[0]?.message ?? "Invalid request." });
      } else {
        next(error);
      }
    }
  };
}

export function createAttemptReportController(service: AttemptReportService) {
  return {
    report: handle("attemptId", (attemptId, userId) => service.getReport({ attemptId, userId })),
    recording: handle("attemptId", (attemptId, userId) => service.getRecording({ attemptId, userId })),
    recordingPiece: handle("attemptId", (attemptId, userId, _body, { pieceId }) =>
      service.getRecordingPiece({ attemptId, userId, pieceId: idSchema.parse(pieceId) }), {
      respond(res, { audio, mimeType }) {
        res.set({ "Content-Type": mimeType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }).send(audio);
      },
    }),
    score: handle("attemptId", async (attemptId, userId, body) =>
      service.setScore({ attemptId, userId, ...setScoreBodySchema.parse(body) })),
    resolve: handle("attemptId", (attemptId, userId) => service.resolveReview({ attemptId, userId })),
    retakes: handle("assignmentId", async (assignmentId, userId, body) =>
      service.giveRetakes({ assignmentId, userId, ...retakesBodySchema.parse(body) }), { validationStatus: 400 }),
    retry: handle("attemptId", (attemptId, userId) => service.retryMarking({ attemptId, userId })),
  };
}
