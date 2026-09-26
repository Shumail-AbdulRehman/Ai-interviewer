import { Router } from "express";
import multer from "multer";
import { extractResumeText } from "../utils/resume.utils.js";
import { authMiddleware, type AuthRequest } from "../middlewares/auth.middleware.js";
import { prisma } from "../lib/prisma.js";
import { InterviewStatus } from "../generated/prisma/enums.js";

export const cvRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

// CV extraction is kept separate from AI analysis; the extracted CV starts a database interview record.
cvRouter.post("/cv", authMiddleware, (req, res) => {
  upload.single("resume")(req, res, async error => {
    if (error) { res.status(400).json({ error: "Upload one PDF smaller than 5 MB." }); return; }
    const file = req.file;
    if (!file || file.buffer.subarray(0, 5).toString() !== "%PDF-") {
      res.status(400).json({ error: "Please upload a valid PDF CV." }); return;
    }
    let cvText: string;
    try {
      cvText = await extractResumeText(file.buffer);
    } catch {
      res.status(422).json({ error: "Could not read this PDF. Please export your CV as a new, unlocked PDF." });
      return;
    }
    if (!cvText.trim()) {
      res.status(422).json({ error: "This PDF has no readable text. Upload a text-based PDF instead of a scan." }); return;
    }
    if (cvText.length > 30000) {
      res.status(422).json({ error: "Your CV is too long. Use a PDF with fewer than 30,000 characters." }); return;
    }
    const authReq = req as AuthRequest;
    if (!authReq.user) {
      res.status(401).json({ error: "Please sign in before uploading a CV." });
      return;
    }

    try {
      await prisma.user.upsert({
        where: { id: authReq.user.id },
        update: { email: authReq.user.email ?? "" },
        create: { id: authReq.user.id, email: authReq.user.email ?? "" },
      });

      const interview = await prisma.interview.create({
        data: {
          userId: authReq.user.id,
          resumeText: cvText,
          candidateContext: {},
          status: InterviewStatus.PREPARING,
        },
      });

      res.json({ interviewId: interview.id, cvText });
    } catch {
      res.status(500).json({ error: "Could not save this interview. Check the database connection and try again." });
    }
  });
});
