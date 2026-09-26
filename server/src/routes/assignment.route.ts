import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { addParticipants, assignmentPdfMiddleware, closeAssignment, createAssignment, deleteTeacherAssignmentMaterial, downloadTeacherAssignmentMaterial, generateBlueprint, getTeacherAssignment, listTeacherAssignments, publishAssignment, reviewBlueprint, updateAssignment, uploadAssignmentPdf } from "../controllers/assignment.controller.js";
import { userRateLimit } from "../middlewares/operational.middleware.js";

export const assignmentRouter = Router();
assignmentRouter.use(authMiddleware);
assignmentRouter.post("/classrooms/:classroomId/assignments", createAssignment);
assignmentRouter.get("/classrooms/:classroomId/assignments", listTeacherAssignments);
assignmentRouter.get("/assignments/:assignmentId", getTeacherAssignment);
assignmentRouter.patch("/assignments/:assignmentId", updateAssignment);
assignmentRouter.post("/assignments/:assignmentId/assets", userRateLimit({ name: "assignment-upload", limit: 12, windowMs: 60 * 60_000 }), assignmentPdfMiddleware, uploadAssignmentPdf);
assignmentRouter.get("/assignments/:assignmentId/assets/:assetId/download", downloadTeacherAssignmentMaterial);
assignmentRouter.delete("/assignments/:assignmentId/assets/:assetId", deleteTeacherAssignmentMaterial);
assignmentRouter.post("/assignments/:assignmentId/blueprint/generate", userRateLimit({ name: "blueprint-generate", limit: 8, windowMs: 60 * 60_000 }), generateBlueprint);
assignmentRouter.post("/assignments/:assignmentId/blueprint/review", reviewBlueprint);
assignmentRouter.post("/assignments/:assignmentId/publish", publishAssignment);
assignmentRouter.post("/assignments/:assignmentId/participants", addParticipants);
assignmentRouter.post("/assignments/:assignmentId/close", closeAssignment);
