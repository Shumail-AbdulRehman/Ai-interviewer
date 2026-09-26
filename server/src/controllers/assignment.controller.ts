import type { Response } from "express";
import type { AuthRequest } from "../middlewares/auth.middleware.js";
import { prisma } from "../lib/prisma.js";
import { AssignmentParticipantStatus, AssignmentStatus, ClassroomRole, InterviewAccessGrantType, MembershipStatus } from "../generated/prisma/enums.js";
import { addParticipantsSchema, assignmentInputSchema, assignmentPatchSchema, parseOrRespond } from "../schemas/platform.schema.js";
import { isForbidden, requireClassroomTeacher } from "../middlewares/authorization.middleware.js";
import multer from "multer";
import path from "node:path";
import { AssetOwnerType } from "../generated/prisma/enums.js";
import { createPrivateDownloadUrl } from "../services/cloudinary.service.js";
import { abandonStagedUpload, deletionOperation, uploadStagedPrivateAsset } from "../services/assetOperations.service.js";
import { AssetOperationStatus } from "../generated/prisma/enums.js";
import { extractResumeText } from "../utils/resume.utils.js";
import { generateAssignmentBlueprint } from "../services/assignmentBlueprint.service.js";
import { emptyAssignmentBlueprint, legacyRubricFromBlueprint, validateAssignmentBlueprint } from "../services/assignmentBlueprintPolicy.service.js";

const assignmentPdfUpload = multer({ storage: multer.memoryStorage(), limits: { files: 1, fileSize: 10 * 1024 * 1024 } });

function actor(req: AuthRequest, res: Response) { if (!req.user) { res.status(401).json({ error: "Unauthorized", code: "UNAUTHORIZED" }); return null; } return req.user.id; }
function failure(res: Response, error: unknown, message: string) { res.status(isForbidden(error) ? 403 : 500).json({ error: isForbidden(error) ? "Teacher access required." : message, code: isForbidden(error) ? "FORBIDDEN" : "REQUEST_FAILED" }); }
function param(req: AuthRequest, key: string) { const value = req.params[key]; return Array.isArray(value) ? value[0] ?? "" : value ?? ""; }

export async function createAssignment(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  const parsed = parseOrRespond(assignmentInputSchema, req.body); if ("error" in parsed) { res.status(400).json({ error: parsed.error, code: "VALIDATION_ERROR" }); return; }
  try { const classroomId = param(req, "classroomId"); await requireClassroomTeacher(classroomId, userId); const blueprint = parsed.data.blueprint; const rubric = blueprint.learningObjectives.length ? legacyRubricFromBlueprint(validateAssignmentBlueprint(blueprint)) : []; const data = await prisma.assignment.create({ data: { classroomId, ...parsed.data, rubric, blueprint } }); res.status(201).json({ data }); } catch (error) { failure(res, error, "Could not create assignment."); }
}

export async function listTeacherAssignments(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  try { const classroomId = param(req, "classroomId"); await requireClassroomTeacher(classroomId, userId); const data = await prisma.assignment.findMany({ where: { classroomId }, include: { _count: { select: { participants: true } } }, orderBy: { createdAt: "desc" } }); res.json({ data }); } catch (error) { failure(res, error, "Could not load assignments."); }
}

export async function getTeacherAssignment(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  const assignment = await prisma.assignment.findUnique({ where: { id: param(req, "assignmentId") }, include: { assets: { where: { deletedAt: null } }, classroom: true, _count: { select: { participants: true } } } });
  if (!assignment) { res.status(404).json({ error: "Assignment not found.", code: "NOT_FOUND" }); return; }
  try { await requireClassroomTeacher(assignment.classroomId, userId); res.json({ data: assignment }); } catch (error) { failure(res, error, "Could not load assignment."); }
}

export async function updateAssignment(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  const parsed = parseOrRespond(assignmentPatchSchema, req.body); if ("error" in parsed) { res.status(400).json({ error: parsed.error, code: "VALIDATION_ERROR" }); return; }
  const assignment = await prisma.assignment.findUnique({ where: { id: param(req, "assignmentId") } });
  if (!assignment) { res.status(404).json({ error: "Assignment not found.", code: "NOT_FOUND" }); return; }
  try {
    await requireClassroomTeacher(assignment.classroomId, userId);
    if (assignment.status !== AssignmentStatus.DRAFT) { res.status(409).json({ error: "Published assignments are immutable. Clone it for material or rubric changes.", code: "ASSIGNMENT_LOCKED" }); return; }
    if (assignment.version !== parsed.data.expectedVersion) { res.status(409).json({ error: "This draft changed in another tab. Reload it before saving.", code: "ASSIGNMENT_CHANGED" }); return; }
    const { expectedVersion: _expectedVersion, ...changes } = parsed.data;
    const opensAt = changes.opensAt ?? assignment.opensAt;
    const dueAt = changes.dueAt ?? assignment.dueAt;
    const targetDurationMinutes = changes.targetDurationMinutes ?? assignment.targetDurationMinutes;
    const maxDurationMinutes = changes.maxDurationMinutes ?? assignment.maxDurationMinutes;
    if (opensAt >= dueAt || targetDurationMinutes > maxDurationMinutes) { res.status(400).json({ error: "Opening time, due time, or duration is invalid.", code: "VALIDATION_ERROR" }); return; }
    const rubric = changes.blueprint ? changes.blueprint.learningObjectives.length ? legacyRubricFromBlueprint(validateAssignmentBlueprint(changes.blueprint)) : [] : undefined;
    const claimed = await prisma.assignment.updateMany({ where: { id: assignment.id, status: AssignmentStatus.DRAFT, version: assignment.version }, data: { ...changes, ...(rubric !== undefined ? { rubric, blueprintVersion: { increment: 1 } } : {}), version: { increment: 1 }, rubricReviewedAt: null, rubricReviewedRevision: null } });
    if (claimed.count !== 1) { res.status(409).json({ error: "This draft changed in another tab. Reload it before saving.", code: "ASSIGNMENT_CHANGED" }); return; }
    const data = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    res.json({ data });
  } catch (error) { failure(res, error, "Could not update assignment."); }
}

export function assignmentPdfMiddleware(req: AuthRequest, res: Response, next: () => void) {
  assignmentPdfUpload.single("assignmentPdf")(req, res, error => {
    if (error) { res.status(400).json({ error: "Upload one PDF smaller than 10 MB.", code: "UPLOAD_INVALID" }); return; }
    next();
  });
}

export async function uploadAssignmentPdf(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  const file = req.file;
  if (!file || file.buffer.subarray(0, 5).toString() !== "%PDF-") { res.status(400).json({ error: "Upload a valid assignment-question PDF.", code: "PDF_REQUIRED" }); return; }
  const assignment = await prisma.assignment.findUnique({ where: { id: param(req, "assignmentId") } });
  if (!assignment) { res.status(404).json({ error: "Assignment not found.", code: "NOT_FOUND" }); return; }
  try {
    await requireClassroomTeacher(assignment.classroomId, userId);
    if (assignment.status !== AssignmentStatus.DRAFT) { res.status(409).json({ error: "Published assignment materials cannot be changed.", code: "ASSIGNMENT_LOCKED" }); return; }
    const extractedText = await extractResumeText(file.buffer);
    if (!extractedText.trim()) { res.status(422).json({ error: "This PDF has no selectable assignment text.", code: "PDF_TEXT_UNREADABLE" }); return; }
    const staged = await uploadStagedPrivateAsset({ buffer: file.buffer, filename: file.originalname, mimeType: "application/pdf", folder: `ai-interviewer/classrooms/${assignment.classroomId}/assignments/${assignment.id}/materials`, ownerType: AssetOwnerType.ASSIGNMENT, ownerId: assignment.id });
    const stored = staged.asset;
    let asset;
    try {
      asset = await prisma.$transaction(async tx => {
        const claimed = await tx.assignment.updateMany({ where: { id: assignment.id, status: AssignmentStatus.DRAFT, version: assignment.version }, data: { version: { increment: 1 }, rubric: [], blueprint: emptyAssignmentBlueprint, blueprintVersion: { increment: 1 }, rubricReviewedAt: null, rubricReviewedRevision: null } });
        if (claimed.count !== 1) throw new Error("ASSIGNMENT_CHANGED");
        const oldAssets = await tx.storedAsset.findMany({ where: { assignmentId: assignment.id, ownerType: AssetOwnerType.ASSIGNMENT, deletedAt: null }, select: { cloudinaryPublicId: true } });
        await tx.storedAsset.updateMany({ where: { assignmentId: assignment.id, ownerType: AssetOwnerType.ASSIGNMENT, deletedAt: null }, data: { deletedAt: new Date() } });
        if (oldAssets.length) await tx.assetOperation.createMany({ data: oldAssets.map(old => deletionOperation({ publicId: old.cloudinaryPublicId, ownerType: AssetOwnerType.ASSIGNMENT, ownerId: assignment.id })) });
        const stagedClaim = await tx.assetOperation.updateMany({ where: { id: staged.operationId, status: AssetOperationStatus.PENDING, expiresAt: { gt: new Date() } }, data: { status: AssetOperationStatus.COMMITTED } });
        if (stagedClaim.count !== 1) throw new Error("ASSIGNMENT_CHANGED");
        return tx.storedAsset.create({ data: { ownerType: AssetOwnerType.ASSIGNMENT, assignmentId: assignment.id, cloudinaryPublicId: stored.publicId, cloudinaryVersion: stored.version, resourceType: stored.resourceType, deliveryType: stored.deliveryType, originalFilename: file.originalname, mimeType: "application/pdf", byteSize: stored.bytes, sha256: stored.sha256, extractedText: extractedText.slice(0, 30000) } });
      });
    } catch (error) {
      await abandonStagedUpload(staged.operationId).catch(() => undefined);
      throw error;
    }
    res.status(201).json({ data: { id: asset.id, originalFilename: asset.originalFilename, byteSize: asset.byteSize } });
  } catch (error) {
    if (error instanceof Error && error.message === "ASSIGNMENT_CHANGED") { res.status(409).json({ error: "This draft changed. Reload and upload again.", code: "ASSIGNMENT_CHANGED" }); return; }
    console.log("error::",error);
    failure(res, error, "Could not upload assignment PDF.");
  }
}

export async function downloadTeacherAssignmentMaterial(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  const assignment = await prisma.assignment.findUnique({ where: { id: param(req, "assignmentId") }, select: { classroomId: true } });
  if (!assignment) { res.status(404).json({ error: "Assignment not found.", code: "NOT_FOUND" }); return; }
  try {
    await requireClassroomTeacher(assignment.classroomId, userId);
    const asset = await prisma.storedAsset.findFirst({ where: { id: param(req, "assetId"), assignmentId: param(req, "assignmentId"), ownerType: AssetOwnerType.ASSIGNMENT, deletedAt: null } });
    if (!asset) { res.status(404).json({ error: "Assignment PDF not found.", code: "NOT_FOUND" }); return; }
    res.json({ data: { url: createPrivateDownloadUrl(asset.cloudinaryPublicId, path.extname(asset.originalFilename).slice(1)) } });
  } catch (error) { failure(res, error, "Could not download assignment PDF."); }
}

export async function deleteTeacherAssignmentMaterial(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  const expectedVersion = Number(req.body?.expectedVersion);
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1) { res.status(400).json({ error: "A valid draft version is required.", code: "VALIDATION_ERROR" }); return; }
  const assignment = await prisma.assignment.findUnique({ where: { id: param(req, "assignmentId") }, select: { classroomId: true } });
  if (!assignment) { res.status(404).json({ error: "Assignment not found.", code: "NOT_FOUND" }); return; }
  try {
    await requireClassroomTeacher(assignment.classroomId, userId);
    const removed = await prisma.$transaction(async tx => {
      const asset = await tx.storedAsset.findFirst({ where: { id: param(req, "assetId"), assignmentId: param(req, "assignmentId"), ownerType: AssetOwnerType.ASSIGNMENT, deletedAt: null }, select: { id: true, cloudinaryPublicId: true } });
      if (!asset) return "NOT_FOUND";
      const claimed = await tx.assignment.updateMany({ where: { id: param(req, "assignmentId"), status: AssignmentStatus.DRAFT, version: expectedVersion }, data: { version: { increment: 1 }, rubric: [], blueprint: emptyAssignmentBlueprint, blueprintVersion: { increment: 1 }, rubricReviewedAt: null, rubricReviewedRevision: null } });
      if (claimed.count !== 1) return "CONFLICT";
      await tx.storedAsset.update({ where: { id: asset.id }, data: { deletedAt: new Date() } });
      await tx.assetOperation.create({ data: deletionOperation({ publicId: asset.cloudinaryPublicId, ownerType: AssetOwnerType.ASSIGNMENT, ownerId: param(req, "assignmentId") }) });
      return "DELETED";
    });
    if (removed === "NOT_FOUND") { res.status(404).json({ error: "Assignment PDF not found.", code: "NOT_FOUND" }); return; }
    if (removed === "CONFLICT") { res.status(409).json({ error: "Draft changed or is no longer editable. Reload before removing its PDF.", code: "ASSIGNMENT_CHANGED" }); return; }
    res.json({ data: { removed: true, version: expectedVersion + 1 } });
  } catch (error) { failure(res, error, "Could not remove assignment PDF."); }
}

export async function generateBlueprint(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  const assignment = await prisma.assignment.findUnique({ where: { id: param(req, "assignmentId") }, include: { assets: { where: { deletedAt: null, ownerType: AssetOwnerType.ASSIGNMENT }, orderBy: { createdAt: "desc" }, take: 1 } } });
  if (!assignment) { res.status(404).json({ error: "Assignment not found.", code: "NOT_FOUND" }); return; }
  try {
    await requireClassroomTeacher(assignment.classroomId, userId);
    if (assignment.status !== AssignmentStatus.DRAFT) { res.status(409).json({ error: "Published assignments cannot be regenerated.", code: "ASSIGNMENT_LOCKED" }); return; }
    const text = assignment.assets[0]?.extractedText;
    if (!text) { res.status(400).json({ error: "Upload a readable assignment-question PDF first.", code: "ASSIGNMENT_PDF_REQUIRED" }); return; }
    const generated = await generateAssignmentBlueprint(text);
    const updated = await prisma.assignment.updateMany({ where: { id: assignment.id, status: AssignmentStatus.DRAFT, version: assignment.version }, data: { rubric: legacyRubricFromBlueprint(generated), blueprint: generated, blueprintVersion: { increment: 1 }, version: { increment: 1 }, rubricReviewedAt: null, rubricReviewedRevision: null } });
    if (updated.count !== 1) { res.status(409).json({ error: "The assignment changed while the rubric was generated. Review and retry.", code: "ASSIGNMENT_CHANGED" }); return; }
    const data = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    res.json({ data: { rubric: data.rubric, blueprint: data.blueprint } });
  } catch (error) { failure(res, error, error instanceof Error ? error.message : "Could not generate rubric."); }
}

export async function reviewBlueprint(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  const assignment = await prisma.assignment.findUnique({ where: { id: param(req, "assignmentId") } });
  if (!assignment) { res.status(404).json({ error: "Assignment not found.", code: "NOT_FOUND" }); return; }
  try {
    await requireClassroomTeacher(assignment.classroomId, userId);
    if (assignment.status !== AssignmentStatus.DRAFT) { res.status(409).json({ error: "Only drafts can be reviewed.", code: "ASSIGNMENT_LOCKED" }); return; }
    if (!Array.isArray(assignment.rubric) || assignment.rubric.length === 0) { res.status(400).json({ error: "Generate a rubric before review.", code: "RUBRIC_REQUIRED" }); return; }
    try { validateAssignmentBlueprint(assignment.blueprint); }
    catch { res.status(400).json({ error: "Every rubric criterion must match one valid learning objective and question tracks must be selected.", code: "BLUEPRINT_INVALID" }); return; }
    const pdfCount = await prisma.storedAsset.count({ where: { assignmentId: assignment.id, ownerType: AssetOwnerType.ASSIGNMENT, deletedAt: null } });
    if (!pdfCount) { res.status(400).json({ error: "Upload an assignment PDF before review.", code: "ASSIGNMENT_PDF_REQUIRED" }); return; }
    const expectedVersion = Number(req.body?.expectedVersion);
    if (!Number.isInteger(expectedVersion) || expectedVersion !== assignment.version) { res.status(409).json({ error: "The draft changed. Reload before reviewing.", code: "ASSIGNMENT_CHANGED" }); return; }
    const claimed = await prisma.assignment.updateMany({ where: { id: assignment.id, status: AssignmentStatus.DRAFT, version: expectedVersion }, data: { rubricReviewedAt: new Date(), rubricReviewedRevision: expectedVersion } });
    if (claimed.count !== 1) { res.status(409).json({ error: "The draft changed. Reload before reviewing.", code: "ASSIGNMENT_CHANGED" }); return; }
    res.json({ data: { rubricReviewedRevision: expectedVersion } });
  } catch (error) { failure(res, error, "Could not review rubric."); }
}

export async function publishAssignment(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  const assignment = await prisma.assignment.findUnique({ where: { id: param(req, "assignmentId") } });
  if (!assignment) { res.status(404).json({ error: "Assignment not found.", code: "NOT_FOUND" }); return; }
  try {
    await requireClassroomTeacher(assignment.classroomId, userId);
    if (assignment.status !== AssignmentStatus.DRAFT) { res.status(409).json({ error: "Only drafts can be published.", code: "INVALID_STATUS" }); return; }
    const pdfCount = await prisma.storedAsset.count({ where: { assignmentId: assignment.id, ownerType: AssetOwnerType.ASSIGNMENT, deletedAt: null } });
    if (!pdfCount) { res.status(400).json({ error: "Upload an assignment-question PDF before publishing.", code: "ASSIGNMENT_PDF_REQUIRED" }); return; }
    if (!Array.isArray(assignment.rubric) || assignment.rubric.length === 0) { res.status(400).json({ error: "Add at least one rubric dimension before publishing.", code: "RUBRIC_REQUIRED" }); return; }
    try { validateAssignmentBlueprint(assignment.blueprint); }
    catch { res.status(400).json({ error: "Review a valid rubric with one criterion per learning objective before publishing.", code: "BLUEPRINT_INVALID" }); return; }
    if (assignment.rubricReviewedRevision !== assignment.version) { res.status(400).json({ error: "Review the current rubric before publishing.", code: "RUBRIC_REVIEW_REQUIRED" }); return; }
    if (assignment.opensAt >= assignment.dueAt || assignment.dueAt <= new Date()) { res.status(400).json({ error: "Choose a valid future due time before publishing.", code: "INVALID_SCHEDULE" }); return; }
    const studentCount = await prisma.classroomMembership.count({ where: { classroomId: assignment.classroomId, role: ClassroomRole.STUDENT, status: MembershipStatus.ACTIVE } });
    if (!studentCount) { res.status(400).json({ error: "Approve at least one student before publishing.", code: "ROSTER_EMPTY" }); return; }
    const data = await prisma.$transaction(async tx => {
      const now = new Date();
      const claimed = await tx.assignment.updateMany({ where: { id: assignment.id, status: AssignmentStatus.DRAFT, version: assignment.version }, data: { status: AssignmentStatus.PUBLISHED, publishedAt: now, version: { increment: 1 } } });
      if (claimed.count !== 1) throw new Error("ASSIGNMENT_CHANGED");
      const studentMemberships = await tx.classroomMembership.findMany({ where: { classroomId: assignment.classroomId, role: ClassroomRole.STUDENT, status: MembershipStatus.ACTIVE }, select: { userId: true } });
      if (!studentMemberships.length) throw new Error("ROSTER_EMPTY");
      for (const member of studentMemberships) {
        const participant = await tx.assignmentParticipant.create({ data: { assignmentId: assignment.id, studentId: member.userId, status: AssignmentParticipantStatus.SUBMISSION_REQUIRED } });
        await tx.interviewAccessGrant.create({ data: { participantId: participant.id, type: InterviewAccessGrantType.ORIGINAL, opensAt: assignment.opensAt, closesAt: assignment.dueAt, maxAttempts: 1, createdById: userId } });
      }
      await tx.auditLog.create({ data: { classroomId: assignment.classroomId, actorId: userId, action: "ASSIGNMENT_PUBLISHED", targetType: "ASSIGNMENT", targetId: assignment.id } });
      return tx.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    });
    res.json({ data });
  } catch (error) {
    if (error instanceof Error && error.message === "ASSIGNMENT_CHANGED") { res.status(409).json({ error: "This assignment changed. Reload before publishing.", code: "ASSIGNMENT_CHANGED" }); return; }
    if (error instanceof Error && error.message === "ROSTER_EMPTY") { res.status(409).json({ error: "No active students remain in this classroom.", code: "ROSTER_EMPTY" }); return; }
    failure(res, error, "Could not publish assignment.");
  }
}

export async function addParticipants(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  const parsed = parseOrRespond(addParticipantsSchema, req.body); if ("error" in parsed) { res.status(400).json({ error: parsed.error, code: "VALIDATION_ERROR" }); return; }
  const assignment = await prisma.assignment.findUnique({ where: { id: param(req, "assignmentId") } });
  if (!assignment) { res.status(404).json({ error: "Assignment not found.", code: "NOT_FOUND" }); return; }
  try {
    await requireClassroomTeacher(assignment.classroomId, userId);
    if (assignment.status !== AssignmentStatus.PUBLISHED) { res.status(409).json({ error: "Students can only be added to a published assignment.", code: "INVALID_STATUS" }); return; }
    const memberships = await prisma.classroomMembership.findMany({ where: { classroomId: assignment.classroomId, userId: { in: parsed.data.studentIds }, role: ClassroomRole.STUDENT, status: MembershipStatus.ACTIVE }, select: { userId: true } });
    const data = await prisma.$transaction(async tx => Promise.all(memberships.map(async member => {
      const participant = await tx.assignmentParticipant.upsert({ where: { assignmentId_studentId: { assignmentId: assignment.id, studentId: member.userId } }, create: { assignmentId: assignment.id, studentId: member.userId, status: AssignmentParticipantStatus.SUBMISSION_REQUIRED }, update: {} });
      const grants = await tx.interviewAccessGrant.count({ where: { participantId: participant.id } });
      if (!grants) await tx.interviewAccessGrant.create({ data: { participantId: participant.id, type: InterviewAccessGrantType.ORIGINAL, opensAt: assignment.opensAt, closesAt: assignment.dueAt, createdById: userId } });
      return participant;
    })));
    res.json({ data });
  } catch (error) { failure(res, error, "Could not add participants."); }
}

export async function closeAssignment(req: AuthRequest, res: Response) {
  const userId = actor(req, res); if (!userId) return;
  const assignment = await prisma.assignment.findUnique({ where: { id: param(req, "assignmentId") } });
  if (!assignment) { res.status(404).json({ error: "Assignment not found.", code: "NOT_FOUND" }); return; }
  try { await requireClassroomTeacher(assignment.classroomId, userId); const data = await prisma.$transaction(async tx => { const updated = await tx.assignment.update({ where: { id: assignment.id }, data: { status: AssignmentStatus.CLOSED, closedAt: new Date() } }); await tx.auditLog.create({ data: { classroomId: assignment.classroomId, actorId: userId, action: "ASSIGNMENT_CLOSED", targetType: "ASSIGNMENT", targetId: assignment.id } }); return updated; }); res.json({ data }); } catch (error) { failure(res, error, "Could not close assignment."); }
}
