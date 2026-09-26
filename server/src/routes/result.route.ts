import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { assignmentResults, attemptDetail, attemptEvaluation, attemptTranscript, downloadAttemptSnapshotFile, grantRetake, retryAttemptEvaluation, selectPrimaryAttempt } from "../controllers/result.controller.js";

export const resultRouter = Router();
resultRouter.use(authMiddleware);
resultRouter.get("/assignments/:assignmentId/results", assignmentResults);
resultRouter.get("/attempts/:attemptId", attemptDetail);
resultRouter.get("/attempts/:attemptId/files/:assetId/download", downloadAttemptSnapshotFile);
resultRouter.get("/attempts/:attemptId/transcript", attemptTranscript);
resultRouter.get("/attempts/:attemptId/evaluation", attemptEvaluation);
resultRouter.post("/attempts/:attemptId/evaluation/retry", retryAttemptEvaluation);
resultRouter.post("/attempts/:attemptId/select-primary", selectPrimaryAttempt);
resultRouter.post("/participants/:participantId/retakes", grantRetake);
