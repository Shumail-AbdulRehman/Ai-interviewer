import { Router, type RequestHandler } from "express";
import { createVivaAssignmentController } from "../controllers/vivaAssignment.controller.js";
import { userRateLimit } from "../middlewares/operational.middleware.js";
import {
  createVivaAssignmentService, type PrepareQueueSender, type VivaAssignmentService,
} from "../viva/assignments/createAssignment.js";

const hour = 60 * 60_000;

export function createVivaAssignmentRouter({ service, auth, pdfUpload }: {
  service: VivaAssignmentService;
  auth: RequestHandler;
  pdfUpload: RequestHandler;
}) {
  const router = Router();
  const controller = createVivaAssignmentController(service);
  router.post("/classrooms/:classroomId/viva-assignments", auth,
    userRateLimit({ name: "viva-assignment-create", limit: 20, windowMs: hour }), controller.create);
  router.post("/viva-assignments/:id/pdf", auth,
    userRateLimit({ name: "viva-assignment-pdf", limit: 12, windowMs: hour }), pdfUpload, controller.uploadPdf);
  router.post("/viva-assignments/:id/prepare", auth,
    userRateLimit({ name: "viva-assignment-prepare", limit: 10, windowMs: hour }), controller.startPrepare);
  router.get("/viva-assignments/:id/prepare", auth, controller.getPrepareStatus);
  return router;
}

// The mounting spec supplies a sender from its started pg-boss instance.
export async function vivaAssignmentRouter(send: PrepareQueueSender) {
  const [
    { prisma }, { authMiddleware }, { isForbidden, requireClassroomTeacher }, { assignmentPdfMiddleware },
    { extractResumeText }, { uploadStagedPrivateAsset, abandonStagedUpload, deletionOperation }, { PDFParse },
  ] = await Promise.all([
    import("../lib/prisma.js"),
    import("../middlewares/auth.middleware.js"),
    import("../middlewares/authorization.middleware.js"),
    import("../controllers/assignment.controller.js"),
    import("../utils/resume.utils.js"),
    import("../services/assetOperations.service.js"),
    import("pdf-parse"),
  ]);
  const service = createVivaAssignmentService({
    db: prisma,
    canTeach: async (classroomId, userId) => {
      try {
        await requireClassroomTeacher(classroomId, userId);
        return true;
      } catch (error) {
        if (isForbidden(error)) return false;
        throw error;
      }
    },
    timezone: process.env.VIVA_TIMEZONE ?? "Asia/Karachi",
    now: () => new Date(),
    extractText: extractResumeText,
    countPages: async buffer => {
      const parser = new PDFParse({ data: buffer });
      try {
        return (await parser.getInfo()).total;
      } finally {
        await parser.destroy();
      }
    },
    stageUpload: uploadStagedPrivateAsset,
    abandonUpload: abandonStagedUpload,
    deletionOperation,
    send,
  });
  return createVivaAssignmentRouter({ service, auth: authMiddleware, pdfUpload: assignmentPdfMiddleware });
}
