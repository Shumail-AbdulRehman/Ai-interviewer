import type { Response } from "express";
import type { AuthRequest } from "../middlewares/auth.middleware.js";
import { prisma } from "../lib/prisma.js";
import { AssetOwnerType, AssignmentParticipantStatus, EvaluationStatus, InterviewAccessGrantType, InterviewAttemptStatus } from "../generated/prisma/enums.js";
import { isForbidden, requireAttemptTeacher, requireClassroomTeacher } from "../middlewares/authorization.middleware.js";
import { parseOrRespond, primaryAttemptSchema, retakeSchema } from "../schemas/platform.schema.js";
import { deriveParticipantStatus } from "../services/participantPolicy.service.js";
import { retryEvaluation } from "../services/evaluationOutbox.service.js";
import { createPrivateDownloadUrl } from "../services/cloudinary.service.js";
import type { Prisma } from "../generated/prisma/client.js";

function actor(req: AuthRequest, res: Response) { if (!req.user) { res.status(401).json({ error: "Unauthorized", code: "UNAUTHORIZED" }); return null; } return req.user.id; }
function param(req: AuthRequest, key: string) { const value = req.params[key]; return Array.isArray(value) ? value[0] ?? "" : value ?? ""; }
export function snapshotObjectives(value: unknown): Array<{ id: string; label: string }> {
  if (!value || typeof value !== "object" || !("blueprint" in value)) return [];
  const blueprint = value.blueprint;
  if (!blueprint || typeof blueprint !== "object" || !("learningObjectives" in blueprint) || !Array.isArray(blueprint.learningObjectives)) return [];
  return blueprint.learningObjectives.flatMap((objective, index) => {
    if (!objective || typeof objective !== "object" || !("id" in objective) || typeof objective.id !== "string") return [];
    const label = "label" in objective && typeof objective.label === "string" && objective.label.trim()
      ? objective.label.trim() : `Assessment criterion ${index + 1}`;
    return [{ id: objective.id, label }];
  });
}

function snapshotFiles(value: unknown): Array<{ id: string; name: string; bytes: number }> {
  if (!value || typeof value !== "object" || !("files" in value) || !Array.isArray(value.files)) return [];
  return value.files.filter((file): file is { id: string; name: string; bytes: number } => Boolean(file && typeof file.id === "string" && typeof file.name === "string" && typeof file.bytes === "number")).map(file => ({ id: file.id, name: file.name, bytes: file.bytes }));
}

export async function assignmentResults(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  const assignment = await prisma.assignment.findUnique({ where: { id: param(req, "assignmentId") } });
  if (!assignment) { res.status(404).json({ error: "Assignment not found.", code: "NOT_FOUND" }); return; }
  try {
    await requireClassroomTeacher(assignment.classroomId, userId);
    const page = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.pageSize ?? 25);
    if (!Number.isInteger(page) || page < 1 || page > 1000 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
      res.status(400).json({ error: "Invalid pagination.", code: "VALIDATION_ERROR" }); return;
    }
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    const interviewFilter = typeof req.query.interview === "string" ? req.query.interview : "ALL";
    const evaluationFilter = typeof req.query.evaluation === "string" ? req.query.evaluation : "ALL";
    if (!["ALL", "NOT_STARTED", "IN_PROGRESS", "COMPLETED"].includes(interviewFilter) || !["ALL", "QUEUED", "PROCESSING", "READY", "FAILED"].includes(evaluationFilter)) {
      res.status(400).json({ error: "Invalid results filter.", code: "VALIDATION_ERROR" }); return;
    }
    const filters: Prisma.AssignmentParticipantWhereInput[] = [];
    if (interviewFilter === "NOT_STARTED") filters.push({ attempts: { none: {} } });
    if (interviewFilter === "IN_PROGRESS") filters.push({ attempts: { some: { status: { in: [InterviewAttemptStatus.CREATED, InterviewAttemptStatus.IN_PROGRESS, InterviewAttemptStatus.COMPLETING] } } } });
    if (interviewFilter === "COMPLETED") filters.push({ attempts: { some: { status: InterviewAttemptStatus.COMPLETED } } });
    if (evaluationFilter !== "ALL") filters.push({ attempts: { some: { evaluation: { is: { status: evaluationFilter as EvaluationStatus } } } } });
    const where: Prisma.AssignmentParticipantWhereInput = { assignmentId: assignment.id, ...(search ? { student: { OR: [{ email: { contains: search, mode: "insensitive" } }, { fullName: { contains: search, mode: "insensitive" } }] } } : {}), ...(filters.length ? { AND: filters } : {}) };
    const [total, participants] = await prisma.$transaction([
      prisma.assignmentParticipant.count({ where }),
      prisma.assignmentParticipant.findMany({ where, include: { student: { select: { id: true, email: true, fullName: true } }, submission: { select: { id: true, status: true } }, grants: { select: { type: true, opensAt: true, closesAt: true, revokedAt: true } }, attempts: { select: { id: true, attemptNumber: true, status: true, startedAt: true, endedAt: true, evaluation: { select: { status: true } } }, orderBy: { attemptNumber: "desc" } } }, orderBy: { student: { email: "asc" } }, skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    const data = participants.map(participant => ({ id: participant.id, student: participant.student, status: deriveParticipantStatus({ ...participant, assignment }), submission: participant.submission, primaryAttemptId: participant.primaryAttemptId, attempts: participant.attempts }));
    res.json({ data, assignment: { id: assignment.id, title: assignment.title, classroomId: assignment.classroomId, dueAt: assignment.dueAt }, pagination: { page, pageSize, total } });
  } catch (error) { res.status(isForbidden(error) ? 403 : 500).json({ error: isForbidden(error) ? "Teacher access required." : "Could not load results.", code: isForbidden(error) ? "FORBIDDEN" : "RESULTS_FAILED" }); }
}

export async function attemptDetail(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  try {
    const attempt = await requireAttemptTeacher(param(req, "attemptId"), userId);
    res.json({ data: {
      id: attempt.id,
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      startedAt: attempt.startedAt,
      endedAt: attempt.endedAt,
      submissionVersion: attempt.submissionVersion,
      participantId: attempt.participantId,
      primaryAttemptId: attempt.participant.primaryAttemptId,
      student: { id: attempt.participant.student.id, email: attempt.participant.student.email, fullName: attempt.participant.student.fullName },
      assignment: { id: attempt.participant.assignment.id, title: attempt.participant.assignment.title, classroomId: attempt.participant.assignment.classroomId },
      snapshotFiles: snapshotFiles(attempt.submissionSnapshot),
      objectives: snapshotObjectives(attempt.assignmentSnapshot),
      evaluationStatus: attempt.evaluation?.status ?? null,
    } });
  } catch (error) { res.status(isForbidden(error) ? 403 : 404).json({ error: "Attempt not found.", code: isForbidden(error) ? "FORBIDDEN" : "NOT_FOUND" }); }
}

export async function downloadAttemptSnapshotFile(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  try {
    const attempt = await requireAttemptTeacher(param(req, "attemptId"), userId);
    const assetId = param(req, "assetId");
    if (!snapshotFiles(attempt.submissionSnapshot).some(file => file.id === assetId)) { res.status(404).json({ error: "Snapshot file not found.", code: "NOT_FOUND" }); return; }
    const asset = await prisma.storedAsset.findFirst({ where: { id: assetId, ownerType: AssetOwnerType.SUBMISSION, submission: { participantId: attempt.participantId }, deletedAt: null }, select: { cloudinaryPublicId: true } });
    if (!asset) { res.status(404).json({ error: "Snapshot file is unavailable.", code: "FILE_UNAVAILABLE" }); return; }
    res.json({ data: { url: createPrivateDownloadUrl(asset.cloudinaryPublicId) } });
  } catch (error) { res.status(isForbidden(error) ? 403 : 500).json({ error: isForbidden(error) ? "Teacher access required." : "Could not prepare file download.", code: isForbidden(error) ? "FORBIDDEN" : "DOWNLOAD_FAILED" }); }
}

export async function attemptTranscript(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  try { const attempt = await requireAttemptTeacher(param(req, "attemptId"), userId); res.json({ data: { attemptId: attempt.id, messages: attempt.messages } }); } catch (error) { res.status(isForbidden(error) ? 403 : 404).json({ error: "Transcript not found.", code: isForbidden(error) ? "FORBIDDEN" : "NOT_FOUND" }); }
}

export async function attemptEvaluation(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  try {
    const attempt = await requireAttemptTeacher(param(req, "attemptId"), userId);
    const evaluation = attempt.evaluation;
    res.json({ data: evaluation ? { attemptId: evaluation.attemptId, status: evaluation.status, generation: evaluation.generation, retryCount: evaluation.retryCount, failureCode: evaluation.failureCode, rubricVersion: evaluation.rubricVersion, model: evaluation.model, promptVersion: evaluation.promptVersion, result: evaluation.status === EvaluationStatus.READY ? evaluation.result : null, evaluatedAt: evaluation.evaluatedAt, updatedAt: evaluation.updatedAt } : null });
  } catch (error) { res.status(isForbidden(error) ? 403 : 404).json({ error: "Evaluation not found.", code: isForbidden(error) ? "FORBIDDEN" : "NOT_FOUND" }); }
}

export async function retryAttemptEvaluation(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  try {
    const attempt = await requireAttemptTeacher(param(req, "attemptId"), userId);
    const result = await retryEvaluation(attempt.id);
    res.json({ data: result });
  } catch (error) {
    const forbidden = isForbidden(error);
    const unavailable = error instanceof Error && error.message === "EVALUATION_NOT_AVAILABLE";
    res.status(forbidden ? 403 : unavailable ? 409 : 500).json({ error: forbidden ? "Teacher access required." : unavailable ? "Evaluation is not available for retry." : "Could not retry evaluation.", code: forbidden ? "FORBIDDEN" : unavailable ? "EVALUATION_NOT_AVAILABLE" : "RETRY_FAILED" });
  }
}

export async function selectPrimaryAttempt(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  const parsed = parseOrRespond(primaryAttemptSchema, req.body); if ("error" in parsed) { res.status(400).json({ error: parsed.error, code: "VALIDATION_ERROR" }); return; }
  try {
    const current = await requireAttemptTeacher(param(req, "attemptId"), userId);
    const selected = await requireAttemptTeacher(parsed.data.attemptId, userId);
    if (current.participantId !== selected.participantId || selected.status !== InterviewAttemptStatus.COMPLETED) { res.status(400).json({ error: "Choose a completed attempt for this student.", code: "INVALID_PRIMARY_ATTEMPT" }); return; }
    const data = await prisma.$transaction(async tx => { const participant = await tx.assignmentParticipant.update({ where: { id: current.participantId }, data: { primaryAttemptId: selected.id } }); await tx.auditLog.create({ data: { classroomId: current.participant.assignment.classroomId, actorId: userId, action: "PRIMARY_ATTEMPT_SELECTED", targetType: "ASSIGNMENT_PARTICIPANT", targetId: current.participantId, metadata: { attemptId: selected.id } } }); return participant; });
    res.json({ data });
  } catch (error) { res.status(isForbidden(error) ? 403 : 500).json({ error: isForbidden(error) ? "Teacher access required." : "Could not select primary attempt.", code: isForbidden(error) ? "FORBIDDEN" : "PRIMARY_SELECTION_FAILED" }); }
}

export async function grantRetake(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  const parsed = parseOrRespond(retakeSchema, req.body); if ("error" in parsed) { res.status(400).json({ error: parsed.error, code: "VALIDATION_ERROR" }); return; }
  const participant = await prisma.assignmentParticipant.findUnique({ where: { id: param(req, "participantId") }, include: { assignment: true } });
  if (!participant) { res.status(404).json({ error: "Assignment student not found.", code: "NOT_FOUND" }); return; }
  try {
    await requireClassroomTeacher(participant.assignment.classroomId, userId);
    const data = await prisma.$transaction(async tx => {
      const grant = await tx.interviewAccessGrant.create({ data: { participantId: participant.id, type: InterviewAccessGrantType.RETAKE, opensAt: parsed.data.opensAt, closesAt: parsed.data.closesAt, maxAttempts: 1, createdById: userId, reason: parsed.data.reason } });
      await tx.assignmentParticipant.update({ where: { id: participant.id }, data: { status: AssignmentParticipantStatus.RETAKE_AVAILABLE, missedAt: null } });
      await tx.auditLog.create({ data: { classroomId: participant.assignment.classroomId, actorId: userId, action: "RETAKE_GRANTED", targetType: "ASSIGNMENT_PARTICIPANT", targetId: participant.id, metadata: { grantId: grant.id } } });
      return grant;
    });
    res.status(201).json({ data });
  } catch (error) { res.status(isForbidden(error) ? 403 : 500).json({ error: isForbidden(error) ? "Teacher access required." : "Could not grant retake.", code: isForbidden(error) ? "FORBIDDEN" : "RETAKE_FAILED" }); }
}
