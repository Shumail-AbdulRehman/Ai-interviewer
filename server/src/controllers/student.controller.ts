import type { Response } from "express";
import multer from "multer";
import path from "node:path";
import type { AuthRequest } from "../middlewares/auth.middleware.js";
import { prisma } from "../lib/prisma.js";
import { AssignmentParticipantStatus, AssignmentStatus, AssetOwnerType, InterviewAttemptStatus, SubmissionStatus } from "../generated/prisma/enums.js";
import { createPrivateDownloadUrl } from "../services/cloudinary.service.js";
import { abandonStagedUpload, deletionOperation, uploadStagedPrivateAsset } from "../services/assetOperations.service.js";
import { AssetOperationStatus } from "../generated/prisma/enums.js";
import { parseOrRespond, repositorySchema } from "../schemas/platform.schema.js";
import { requireAssignmentStudent } from "../middlewares/authorization.middleware.js";
import { config } from "../config/env.js";
import { deriveParticipantStatus } from "../services/participantPolicy.service.js";
import { AttemptPolicyError, reserveAssignmentAttempt } from "../services/attemptReservation.service.js";
import { extractSolutionText, SolutionExtractionError } from "../services/solutionExtraction.service.js";

const upload = multer({ storage: multer.memoryStorage(), limits: { files: 3, fileSize: 10 * 1024 * 1024, fieldSize: 32 * 1024 } });
const allowedExtensions = new Set([".pdf", ".zip", ".txt", ".md", ".docx", ".js", ".ts", ".tsx", ".jsx", ".py", ".java", ".c", ".cpp", ".cs", ".json", ".sql", ".css"]);
const prohibitedExtensions = new Set([".exe", ".dll", ".sh", ".bat", ".cmd", ".html", ".htm", ".svg"]);

function actor(req: AuthRequest, res: Response) { if (!req.user) { res.status(401).json({ error: "Unauthorized", code: "UNAUTHORIZED" }); return null; } return req.user.id; }
function param(req: AuthRequest, key: string) { const value = req.params[key]; return Array.isArray(value) ? value[0] ?? "" : value ?? ""; }
function sanitizeName(name: string) { return path.basename(name).replace(/[\x00-\x1f]/g, "").slice(0, 180); }
function safeFile(file: Express.Multer.File) {
  const name = sanitizeName(file.originalname);
  const ext = path.extname(name).toLowerCase();
  if (!name || name !== file.originalname || name.includes("\\") || name.includes("/") || prohibitedExtensions.has(ext) || !allowedExtensions.has(ext)) return null;
  if (file.mimetype === "text/html" || file.mimetype === "image/svg+xml") return null;
  if (ext === ".pdf" && file.buffer.subarray(0, 5).toString() !== "%PDF-") return null;
  if ((ext === ".zip" || ext === ".docx") && file.buffer.subarray(0, 2).toString() !== "PK") return null;
  if (ext !== ".pdf" && ext !== ".zip" && ext !== ".docx" && file.buffer.includes(0)) return null;
  return { name, ext };
}

export function submissionUploadMiddleware(req: AuthRequest, res: Response, next: () => void) {
  upload.array("files", 3)(req, res, error => {
    if (error) { res.status(400).json({ error: "Upload up to three files, each no larger than 10 MB.", code: "UPLOAD_INVALID" }); return; }
    next();
  });
}

export async function listStudentAssignments(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  if (req.user?.accountRole !== "STUDENT") { res.status(403).json({ error: "Student account required.", code: "STUDENT_ACCOUNT_REQUIRED" }); return; }
  const participants = await prisma.assignmentParticipant.findMany({ where: { studentId: userId, assignment: { classroom: { memberships: { some: { userId, role: "STUDENT", status: "ACTIVE" } } } } }, include: { assignment: { include: { classroom: { select: { id: true, name: true, courseCode: true, timezone: true } } } }, submission: { include: { assets: { where: { deletedAt: null }, select: { id: true, originalFilename: true, byteSize: true } } } }, attempts: { select: { id: true, status: true, attemptNumber: true }, orderBy: { attemptNumber: "desc" } }, grants: { select: { type: true, opensAt: true, closesAt: true, revokedAt: true } } }, orderBy: { assignedAt: "desc" } });
  const data = participants.map(participant => ({ id: participant.id, status: deriveParticipantStatus(participant), assignment: { id: participant.assignment.id, title: participant.assignment.title, opensAt: participant.assignment.opensAt, dueAt: participant.assignment.dueAt, classroom: participant.assignment.classroom }, submission: participant.submission ? { status: participant.submission.status, version: participant.submission.version, assets: participant.submission.assets } : null, attempts: participant.attempts }));
  res.json({ data });
}

export async function getStudentAssignment(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  if (req.user?.accountRole !== "STUDENT") { res.status(403).json({ error: "Student account required.", code: "STUDENT_ACCOUNT_REQUIRED" }); return; }
  try {
    const participant = await requireAssignmentStudent(param(req, "assignmentId"), userId);
    const attempts = await prisma.assignmentInterviewAttempt.findMany({ where: { participantId: participant.id }, select: { id: true, status: true } });
    const status = deriveParticipantStatus({ ...participant, attempts });
    const materials = await prisma.storedAsset.findMany({ where: { assignmentId: participant.assignment.id, ownerType: AssetOwnerType.ASSIGNMENT, deletedAt: null }, select: { id: true, originalFilename: true, byteSize: true, mimeType: true } });
    res.json({ data: { id: participant.id, status, activeAttemptId: attempts.find(item => item.status === InterviewAttemptStatus.CREATED || item.status === InterviewAttemptStatus.IN_PROGRESS || item.status === InterviewAttemptStatus.COMPLETING)?.id ?? null, interviewsAvailable: config.ASSIGNMENT_INTERVIEWS_ENABLED, assignment: { id: participant.assignment.id, title: participant.assignment.title, instructions: participant.assignment.instructions, opensAt: participant.assignment.opensAt, dueAt: participant.assignment.dueAt, targetDurationMinutes: participant.assignment.targetDurationMinutes, maxDurationMinutes: participant.assignment.maxDurationMinutes, interviewLanguage: participant.assignment.interviewLanguage, materials }, submission: participant.submission ? { id: participant.submission.id, status: participant.submission.status, version: participant.submission.version, repositoryUrl: participant.submission.repositoryUrl, assets: participant.submission.assets.map(asset => ({ id: asset.id, originalFilename: asset.originalFilename, byteSize: asset.byteSize, mimeType: asset.mimeType })) } : null } });
  } catch { res.status(404).json({ error: "Assignment not found.", code: "NOT_FOUND" }); }
}

export async function downloadAssignmentMaterial(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  if (req.user?.accountRole !== "STUDENT") { res.status(403).json({ error: "Student account required.", code: "STUDENT_ACCOUNT_REQUIRED" }); return; }
  try {
    const assignmentId = param(req, "assignmentId");
    await requireAssignmentStudent(assignmentId, userId);
    const asset = await prisma.storedAsset.findFirst({ where: { id: param(req, "assetId"), assignmentId, ownerType: AssetOwnerType.ASSIGNMENT, deletedAt: null } });
    if (!asset) { res.status(404).json({ error: "Assignment PDF not found.", code: "NOT_FOUND" }); return; }
    res.json({ data: { url: createPrivateDownloadUrl(asset.cloudinaryPublicId, path.extname(asset.originalFilename).slice(1)) } });
  } catch { res.status(404).json({ error: "Assignment material not found.", code: "NOT_FOUND" }); }
}

export async function uploadSubmissionAssets(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  if (req.user?.accountRole !== "STUDENT") { res.status(403).json({ error: "Student account required.", code: "STUDENT_ACCOUNT_REQUIRED" }); return; }
  const files = (req.files ?? []) as Express.Multer.File[];
  if (!files.length) { res.status(400).json({ error: "Choose at least one allowed solution file.", code: "FILE_REQUIRED" }); return; }
  if (files.reduce((total, file) => total + file.size, 0) > 25 * 1024 * 1024) { res.status(400).json({ error: "Solutions may total at most 25 MB.", code: "FILES_TOO_LARGE" }); return; }
  const safeFiles = files.map(safeFile);
  if (safeFiles.some(file => !file)) { res.status(400).json({ error: "One or more files are not allowed.", code: "FILE_TYPE_INVALID" }); return; }
  try {
    const participant = await requireAssignmentStudent(param(req, "assignmentId"), userId);
    const status = deriveParticipantStatus(participant);
    if (status === AssignmentParticipantStatus.MISSED || status === AssignmentParticipantStatus.COMPLETED || participant.assignment.status !== AssignmentStatus.PUBLISHED || new Date() < participant.assignment.opensAt || new Date() >= participant.assignment.dueAt) { res.status(409).json({ error: "This submission can no longer be changed.", code: "SUBMISSION_LOCKED" }); return; }
    if (participant.submission?.status === SubmissionStatus.LOCKED) { res.status(409).json({ error: "Your solution was locked when the interview began.", code: "SUBMISSION_LOCKED" }); return; }
    const submission = participant.submission ?? await prisma.assignmentSubmission.upsert({ where: { participantId: participant.id }, create: { participantId: participant.id }, update: {} });
    const existingBytes = participant.submission?.assets.reduce((total, asset) => total + asset.byteSize, 0) ?? 0;
    if ((participant.submission?.assets.length ?? 0) + files.length > 3) { res.status(400).json({ error: "A solution can contain at most three files. Remove an existing file first.", code: "TOO_MANY_FILES" }); return; }
    if (existingBytes + files.reduce((total, file) => total + file.size, 0) > 25 * 1024 * 1024) { res.status(400).json({ error: "Your solution may total at most 25 MB. Remove an existing file first.", code: "FILES_TOO_LARGE" }); return; }
    const extracted = await Promise.all(files.map((file, index) => extractSolutionText(file.buffer, safeFiles[index]!.name)));
    const folder = `ai-interviewer/classrooms/${participant.assignment.classroomId}/assignments/${participant.assignmentId}/submissions/${submission.id}`;
    const uploaded: Array<Awaited<ReturnType<typeof uploadStagedPrivateAsset>>> = [];
    let data;
    try {
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index]; const safe = safeFiles[index]!;
        uploaded.push(await uploadStagedPrivateAsset({ buffer: file.buffer, filename: safe.name, mimeType: file.mimetype || "application/octet-stream", folder, ownerType: AssetOwnerType.SUBMISSION, ownerId: submission.id }));
      }
      data = await prisma.$transaction(async tx => {
        const current = await tx.assignmentSubmission.findUniqueOrThrow({ where: { id: submission.id }, include: { assets: { where: { deletedAt: null } }, participant: { include: { assignment: true } } } });
        if (current.version !== submission.version || current.status === SubmissionStatus.LOCKED || current.participant.assignment.status !== AssignmentStatus.PUBLISHED || new Date() >= current.participant.assignment.dueAt) throw new Error("SUBMISSION_CHANGED");
        if (current.assets.length + files.length > 3 || current.assets.reduce((sum, asset) => sum + asset.byteSize, 0) + uploaded.reduce((sum, item) => sum + item.asset.bytes, 0) > 25 * 1024 * 1024) throw new Error("FILE_LIMIT_CHANGED");
        const claimed = await tx.assignmentSubmission.updateMany({ where: { id: submission.id, version: submission.version, status: { in: [SubmissionStatus.DRAFT, SubmissionStatus.SUBMITTED] } }, data: { version: { increment: 1 }, status: SubmissionStatus.DRAFT, submittedAt: null } });
        if (claimed.count !== 1) throw new Error("SUBMISSION_CHANGED");
        await tx.assignmentParticipant.update({ where: { id: participant.id }, data: { status: AssignmentParticipantStatus.SUBMISSION_REQUIRED } });
        const rows = [];
        for (let index = 0; index < uploaded.length; index += 1) {
          const { asset: stored, operationId } = uploaded[index]; const file = files[index]; const safe = safeFiles[index]!;
          const staged = await tx.assetOperation.updateMany({ where: { id: operationId, status: AssetOperationStatus.PENDING, expiresAt: { gt: new Date() } }, data: { status: AssetOperationStatus.COMMITTED } });
          if (staged.count !== 1) throw new Error("UPLOAD_EXPIRED");
          rows.push(await tx.storedAsset.create({ data: { ownerType: AssetOwnerType.SUBMISSION, submissionId: submission.id, cloudinaryPublicId: stored.publicId, cloudinaryVersion: stored.version, resourceType: stored.resourceType, deliveryType: stored.deliveryType, originalFilename: safe.name, mimeType: file.mimetype || "application/octet-stream", byteSize: stored.bytes, sha256: stored.sha256, extractedText: extracted[index] } }));
        }
        return rows;
      });
    } catch (error) {
      await Promise.allSettled(uploaded.map(item => abandonStagedUpload(item.operationId)));
      throw error;
    }
    res.status(201).json({ data: data.map(asset => ({ id: asset.id, originalFilename: asset.originalFilename, byteSize: asset.byteSize, mimeType: asset.mimeType })) });
  } catch (error) {
    if (error instanceof SolutionExtractionError) { res.status(error.code === "UNSAFE_ARCHIVE" ? 400 : 422).json({ error: error.message, code: error.code }); return; }
    const conflict = error instanceof Error && (error.message === "SUBMISSION_CHANGED" || error.message === "FILE_LIMIT_CHANGED" || error.message === "UPLOAD_EXPIRED");
    res.status(conflict ? 409 : 500).json({ error: conflict ? "Your solution changed while uploading. Reload and try again." : "Could not upload solution files.", code: conflict ? "SUBMISSION_CHANGED" : "UPLOAD_FAILED" });
  }
}

export async function updateSubmission(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  if (req.user?.accountRole !== "STUDENT") { res.status(403).json({ error: "Student account required.", code: "STUDENT_ACCOUNT_REQUIRED" }); return; }
  const parsed = parseOrRespond(repositorySchema, req.body); if ("error" in parsed) { res.status(400).json({ error: parsed.error, code: "VALIDATION_ERROR" }); return; }
  try {
    const participant = await requireAssignmentStudent(param(req, "assignmentId"), userId);
    if (!participant.submission || participant.submission.status === SubmissionStatus.LOCKED || participant.assignment.status !== AssignmentStatus.PUBLISHED || new Date() < participant.assignment.opensAt || new Date() >= participant.assignment.dueAt) { res.status(409).json({ error: "This submission cannot be edited now.", code: "SUBMISSION_LOCKED" }); return; }
    const claimed = await prisma.assignmentSubmission.updateMany({ where: { id: participant.submission.id, version: parsed.data.expectedVersion, status: { in: [SubmissionStatus.DRAFT, SubmissionStatus.SUBMITTED] } }, data: { repositoryUrl: parsed.data.repositoryUrl, status: SubmissionStatus.DRAFT, submittedAt: null, version: { increment: 1 } } });
    if (claimed.count !== 1) { res.status(409).json({ error: "Your solution changed. Reload before saving.", code: "SUBMISSION_CHANGED" }); return; }
    const data = await prisma.assignmentSubmission.findUniqueOrThrow({ where: { id: participant.submission.id } });
    res.json({ data: { id: data.id, status: data.status, version: data.version, repositoryUrl: data.repositoryUrl } });
  } catch { res.status(404).json({ error: "Assignment not found.", code: "NOT_FOUND" }); }
}

export async function deleteSubmissionAsset(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  if (req.user?.accountRole !== "STUDENT") { res.status(403).json({ error: "Student account required.", code: "STUDENT_ACCOUNT_REQUIRED" }); return; }
  const expectedVersion = Number(req.body?.expectedVersion);
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1) { res.status(400).json({ error: "A valid solution version is required.", code: "VALIDATION_ERROR" }); return; }
  try {
    const participant = await requireAssignmentStudent(param(req, "assignmentId"), userId);
    const submission = participant.submission;
    if (!submission || submission.status === SubmissionStatus.LOCKED || participant.assignment.status !== AssignmentStatus.PUBLISHED || new Date() < participant.assignment.opensAt || new Date() >= participant.assignment.dueAt) { res.status(409).json({ error: "This solution cannot be edited now.", code: "SUBMISSION_LOCKED" }); return; }
    const asset = submission.assets.find(item => item.id === param(req, "assetId"));
    if (!asset) { res.status(404).json({ error: "File not found.", code: "NOT_FOUND" }); return; }
    const removed = await prisma.$transaction(async tx => {
      const claimed = await tx.assignmentSubmission.updateMany({ where: { id: submission.id, version: expectedVersion, status: { in: [SubmissionStatus.DRAFT, SubmissionStatus.SUBMITTED] } }, data: { version: { increment: 1 }, status: SubmissionStatus.DRAFT, submittedAt: null } });
      if (claimed.count !== 1) return false;
      await tx.storedAsset.updateMany({ where: { id: asset.id, submissionId: submission.id, deletedAt: null }, data: { deletedAt: new Date() } });
      await tx.assetOperation.create({ data: deletionOperation({ publicId: asset.cloudinaryPublicId, ownerType: AssetOwnerType.SUBMISSION, ownerId: submission.id }) });
      await tx.assignmentParticipant.update({ where: { id: participant.id }, data: { status: AssignmentParticipantStatus.SUBMISSION_REQUIRED } });
      return true;
    });
    if (!removed) { res.status(409).json({ error: "Your solution changed. Reload and try again.", code: "SUBMISSION_CHANGED" }); return; }
    res.json({ data: { removed: true } });
  } catch { res.status(404).json({ error: "Assignment not found.", code: "NOT_FOUND" }); }
}

export async function submitSolution(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  if (req.user?.accountRole !== "STUDENT") { res.status(403).json({ error: "Student account required.", code: "STUDENT_ACCOUNT_REQUIRED" }); return; }
  try {
    const participant = await requireAssignmentStudent(param(req, "assignmentId"), userId);
    const submission = participant.submission;
    if (!submission?.assets.length) { res.status(400).json({ error: "Upload at least one solution file first.", code: "FILE_REQUIRED" }); return; }
    const now = new Date();
    if (submission.status === SubmissionStatus.LOCKED || participant.assignment.status !== AssignmentStatus.PUBLISHED || now < participant.assignment.opensAt || now >= participant.assignment.dueAt) { res.status(409).json({ error: "This submission cannot be submitted now.", code: "SUBMISSION_LOCKED" }); return; }
    if (submission.status === SubmissionStatus.SUBMITTED) { res.json({ data: { id: submission.id, status: submission.status, version: submission.version, submittedAt: submission.submittedAt } }); return; }
    const data = await prisma.$transaction(async tx => {
      const current = await tx.assignmentSubmission.findUniqueOrThrow({ where: { id: submission.id }, include: { assets: { where: { deletedAt: null }, select: { id: true } }, participant: { include: { assignment: true } } } });
      const changed = current.version !== submission.version || current.status !== SubmissionStatus.DRAFT || !current.assets.length || current.participant.assignment.status !== AssignmentStatus.PUBLISHED || now >= current.participant.assignment.dueAt;
      if (changed) throw new Error("SUBMISSION_CHANGED");
      const claimed = await tx.assignmentSubmission.updateMany({ where: { id: submission.id, status: SubmissionStatus.DRAFT, version: submission.version }, data: { status: SubmissionStatus.SUBMITTED, submittedAt: now } });
      if (claimed.count !== 1) throw new Error("SUBMISSION_CHANGED");
      await tx.assignmentParticipant.update({ where: { id: participant.id }, data: { status: AssignmentParticipantStatus.INTERVIEW_AVAILABLE } });
      return tx.assignmentSubmission.findUniqueOrThrow({ where: { id: submission.id }, select: { id: true, status: true, version: true, submittedAt: true } });
    });
    res.json({ data });
  } catch (error) {
    const conflict = error instanceof Error && error.message === "SUBMISSION_CHANGED";
    res.status(conflict ? 409 : 404).json({ error: conflict ? "Solution changed. Reload and submit again." : "Assignment not found.", code: conflict ? "SUBMISSION_CHANGED" : "NOT_FOUND" });
  }
}

export async function createAttempt(req: AuthRequest, res: Response) {
  if (!config.ASSIGNMENT_INTERVIEWS_ENABLED) {
    res.status(503).json({ error: "Assignment interviews are not available yet.", code: "INTERVIEWS_UNAVAILABLE" });
    return;
  }
  const userId = actor(req, res); if (!userId) return;
  if (req.user?.accountRole !== "STUDENT") { res.status(403).json({ error: "Student account required.", code: "STUDENT_ACCOUNT_REQUIRED" }); return; }
  try {
    const data = await reserveAssignmentAttempt(param(req, "assignmentId"), userId);
    res.status(data.resume ? 200 : 201).json({ data });
  } catch (error) {
    if (error instanceof AttemptPolicyError) { res.status(error.httpStatus).json({ error: error.message, code: error.code }); return; }
    res.status(503).json({ error: "Could not reserve an interview. Please retry.", code: "RESERVATION_UNAVAILABLE" });
  }
}

export async function downloadSubmissionAsset(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  const asset = await prisma.storedAsset.findFirst({
    where: { id: param(req, "assetId"), submissionId: param(req, "submissionId"), deletedAt: null },
    include: {
      submission: {
        include: {
          participant: {
            include: {
              assignment: {
                include: {
                  classroom: { include: { memberships: { where: { userId } } } },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!asset?.submission) { res.status(404).json({ error: "File not found.", code: "NOT_FOUND" }); return; }
  const membership = asset.submission.participant.assignment.classroom.memberships.find(item => item.status === "ACTIVE");
  const canAccess = Boolean(membership && (membership.role === "TEACHER" || (membership.role === "STUDENT" && asset.submission.participant.studentId === userId)));
  if (!canAccess) { res.status(403).json({ error: "You cannot access this solution.", code: "FORBIDDEN" }); return; }
  res.json({ data: { url: createPrivateDownloadUrl(asset.cloudinaryPublicId, path.extname(asset.originalFilename).slice(1)) } });
}
