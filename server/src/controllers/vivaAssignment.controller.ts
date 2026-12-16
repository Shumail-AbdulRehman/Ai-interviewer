import type { RequestHandler } from "express";
import { z } from "zod";
import type { AuthRequest } from "../middlewares/auth.middleware.js";
import { parseOrRespond } from "../schemas/platform.schema.js";
import { VivaAssignmentError, type VivaAssignmentService } from "../viva/assignments/createAssignment.js";
import { createAssignmentBodySchema } from "../viva/contracts/dto.js";
import { NotEnoughTimeError } from "../viva/schedule/slots.js";

const classroomParams = z.object({ classroomId: z.string().min(1) });
const assignmentParams = z.object({ id: z.string().min(1) });
const createBody = createAssignmentBodySchema.refine(body => body.title.length <= 180, {
  path: ["title"],
  message: "Use a title with at most 180 characters.",
});

type AssignmentErrorCode = VivaAssignmentError["code"];

function route<P, B>(
  paramsSchema: z.ZodType<P>,
  bodySchema: z.ZodType<B>,
  successStatus: number,
  action: (req: AuthRequest, userId: string, params: P, body: B) => Promise<unknown>,
  errorStatuses: Partial<Record<AssignmentErrorCode, number>> = {},
): RequestHandler {
  return async (req: AuthRequest, res, next) => {
    if (!req.user) {
      res.status(401).json({ code: "UNAUTHORIZED", error: "Please sign in." });
      return;
    }
    const parsed = parseOrRespond(z.object({ params: paramsSchema, body: bodySchema }), req);
    if ("error" in parsed) {
      res.status(400).json({ code: "VALIDATION_ERROR", error: parsed.error });
      return;
    }

    try {
      res.status(successStatus).json(await action(req, req.user.id, parsed.data.params, parsed.data.body));
    } catch (error) {
      if (error instanceof NotEnoughTimeError) {
        res.status(422).json({ code: error.code, error: error.message, details: error.details });
      } else if (error instanceof VivaAssignmentError) {
        const statuses: Record<AssignmentErrorCode, number> = {
          FORBIDDEN: 403,
          NOT_FOUND: 404,
          INVALID_STUDENTS: 422,
          PDF_REQUIRED: 400,
          PDF_NO_TEXT: 422,
          PDF_TEXT_UNREADABLE: 422,
          ASSIGNMENT_LOCKED: 409,
          ASSIGNMENT_CHANGED: 409,
          PREPARE_QUEUE_UNAVAILABLE: 503,
        };
        res.status(errorStatuses[error.code] ?? statuses[error.code]).json({ code: error.code, error: error.message });
      } else {
        next(error);
      }
    }
  };
}

export function createVivaAssignmentController(service: VivaAssignmentService) {
  return {
    create: route(classroomParams, createBody, 201, (_req, userId, { classroomId }, body) =>
      service.create({ classroomId, userId, body })),
    uploadPdf: route(assignmentParams, z.unknown(), 201, (req, userId, { id }) =>
      service.uploadPdf({ assignmentId: id, userId }, req.file)),
    startPrepare: route(assignmentParams, z.unknown(), 202, (_req, userId, { id }) =>
      service.startPrepare({ assignmentId: id, userId }), { PDF_REQUIRED: 409 }),
    getPrepareStatus: route(assignmentParams, z.unknown(), 200, (_req, userId, { id }) =>
      service.getPrepareStatus({ assignmentId: id, userId })),
  };
}
