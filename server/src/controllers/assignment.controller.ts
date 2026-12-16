import type { Response } from "express";
import multer from "multer";
import type { AuthRequest } from "../middlewares/auth.middleware.js";

const assignmentPdfUpload = multer({ storage: multer.memoryStorage(), limits: { files: 1, fileSize: 10 * 1024 * 1024 } });

export function assignmentPdfMiddleware(req: AuthRequest, res: Response, next: () => void) {
  assignmentPdfUpload.single("assignmentPdf")(req, res, error => {
    if (error) { res.status(400).json({ error: "Upload one PDF smaller than 10 MB.", code: "UPLOAD_INVALID" }); return; }
    next();
  });
}
