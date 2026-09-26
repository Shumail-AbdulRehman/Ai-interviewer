import { Router } from "express";
import { createRealtimeToken, preInterview } from "../controllers/interview.controller.js";
import { upload } from "../middlewares/upload.middleware.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";

const router = Router();

router.post(
  "/pre-interview",
  upload.single("resume"),
  authMiddleware,
  preInterview
);

router.post(
    "/:interviewId/realtime-token",
    authMiddleware,
    createRealtimeToken

)

export default router;