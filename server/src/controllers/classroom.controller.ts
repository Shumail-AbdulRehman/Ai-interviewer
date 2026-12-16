import type { Response } from "express";
import type { AuthRequest } from "../middlewares/auth.middleware.js";
import { prisma } from "../lib/prisma.js";
import { AccountRole, ClassroomRole, JoinRequestStatus, MembershipStatus } from "../generated/prisma/enums.js";
import { createJoinCode, hashJoinCode, joinCodeLast4 } from "../services/classCode.service.js";
import { createClassroomSchema, parseOrRespond, requestJoinSchema, updateClassroomSchema } from "../schemas/platform.schema.js";
import { isForbidden, requireClassroomTeacher } from "../middlewares/authorization.middleware.js";
import { reconcileStudentSlots } from "../viva/schedule/reconcileStudentSlots.default.js";

function userId(req: AuthRequest, res: Response) {
  if (!req.user) { res.status(401).json({ error: "Unauthorized", code: "UNAUTHORIZED" }); return null; }
  return req.user.id;
}
function param(req: AuthRequest, key: string) { const value = req.params[key]; return Array.isArray(value) ? value[0] ?? "" : value ?? ""; }

async function ensureLocalUser(req: AuthRequest) {
  if (!req.user) throw new Error("Unauthorized");
  if (!req.user.email) throw new Error("Email required");
  return prisma.user.upsert({ where: { id: req.user.id }, update: { email: req.user.email }, create: { id: req.user.id, email: req.user.email, accountRole: req.user.accountRole === "TEACHER" ? AccountRole.TEACHER : AccountRole.STUDENT } });
}

export async function previewJoin(req: AuthRequest, res: Response) {
  const actorId = userId(req, res); if (!actorId) return;
  const code = param(req, "code");
  const classroom = await prisma.classroom.findFirst({ where: { joinCodeHash: hashJoinCode(code), allowJoinRequests: true, OR: [{ joinCodeExpiresAt: null }, { joinCodeExpiresAt: { gt: new Date() } }] }, select: { id: true, name: true, courseCode: true, description: true } });
  if (!classroom) { res.status(404).json({ error: "This class link is invalid or has expired.", code: "INVALID_JOIN_LINK" }); return; }
  const [membership, request] = await Promise.all([
    prisma.classroomMembership.findFirst({ where: { classroomId: classroom.id, userId: actorId, status: MembershipStatus.ACTIVE }, select: { id: true } }),
    prisma.classroomJoinRequest.findUnique({ where: { classroomId_studentId: { classroomId: classroom.id, studentId: actorId } }, select: { status: true } }),
  ]);
  res.json({ data: { classroom, state: membership ? "ALREADY_MEMBER" : request?.status === JoinRequestStatus.PENDING ? "PENDING" : "CAN_REQUEST" } });
}

export async function createClassroom(req: AuthRequest, res: Response) {
  const actorId = userId(req, res); if (!actorId) return;
  const parsed = parseOrRespond(createClassroomSchema, req.body); if ("error" in parsed) { res.status(400).json({ error: parsed.error, code: "VALIDATION_ERROR" }); return; }
  if (parsed.data.joinCodeExpiresAt && parsed.data.joinCodeExpiresAt <= new Date()) { res.status(400).json({ error: "Code expiry must be in the future.", code: "VALIDATION_ERROR" }); return; }
  const code = createJoinCode();
  try {
    const user = await ensureLocalUser(req);
    if (user.accountRole !== AccountRole.TEACHER) { res.status(403).json({ error: "Only teacher accounts can create classrooms.", code: "TEACHER_ACCOUNT_REQUIRED" }); return; }
    const classroom = await prisma.$transaction(async tx => {
      const created = await tx.classroom.create({ data: { ...parsed.data, joinCodeHash: hashJoinCode(code), joinCodeLast4: joinCodeLast4(code), ownerId: actorId } });
      await tx.classroomMembership.create({ data: { classroomId: created.id, userId: actorId, role: ClassroomRole.TEACHER } });
      await tx.auditLog.create({ data: { classroomId: created.id, actorId, action: "CLASSROOM_CREATED", targetType: "CLASSROOM", targetId: created.id } });
      return created;
    });
    const { joinCodeHash: _hash, ...safeClassroom } = classroom;
    res.status(201).json({ data: { ...safeClassroom, joinCode: code, invitePath: `/join/${code}` } });
  } catch { res.status(500).json({ error: "Could not create classroom.", code: "CREATE_FAILED" }); }
}

export async function listClassrooms(req: AuthRequest, res: Response) {
  const actorId = userId(req, res); if (!actorId) return;
  const data = await prisma.classroomMembership.findMany({
    where: { userId: actorId, status: MembershipStatus.ACTIVE },
    include: { classroom: { include: { _count: { select: { memberships: { where: { role: ClassroomRole.STUDENT, status: MembershipStatus.ACTIVE } }, joinRequests: { where: { status: JoinRequestStatus.PENDING } }, assignments: true } } } } },
    orderBy: { updatedAt: "desc" },
  });
  res.json({ data: data.map(item => ({ role: item.role, classroom: {
    id: item.classroom.id,
    name: item.classroom.name,
    courseCode: item.classroom.courseCode,
    description: item.classroom.description,
    timezone: item.classroom.timezone,
    _count: item.role === ClassroomRole.TEACHER ? item.classroom._count : undefined,
  } })) });
}

export async function getClassroom(req: AuthRequest, res: Response) {
  const actorId = userId(req, res); if (!actorId) return;
  const classroomId = param(req, "classroomId");
  const membership = await prisma.classroomMembership.findFirst({ where: { classroomId, userId: actorId, status: MembershipStatus.ACTIVE }, include: { classroom: { include: { assignments: { orderBy: { createdAt: "desc" } }, _count: { select: { memberships: { where: { role: ClassroomRole.STUDENT, status: MembershipStatus.ACTIVE } }, joinRequests: { where: { status: JoinRequestStatus.PENDING } } } } } } } });
  if (!membership) { res.status(404).json({ error: "Classroom not found.", code: "NOT_FOUND" }); return; }
  const classroom = membership.classroom;
  if (membership.role === ClassroomRole.STUDENT) {
    res.json({ data: { role: membership.role, classroom: { id: classroom.id, name: classroom.name, courseCode: classroom.courseCode, description: classroom.description, timezone: classroom.timezone } } });
    return;
  }
  const { joinCodeHash: _hash, ...safeClassroom } = classroom;
  res.json({ data: { role: membership.role, classroom: safeClassroom } });
}

export async function updateClassroom(req: AuthRequest, res: Response) {
  const actorId = userId(req, res); if (!actorId) return;
  const parsed = parseOrRespond(updateClassroomSchema, req.body); if ("error" in parsed) { res.status(400).json({ error: parsed.error, code: "VALIDATION_ERROR" }); return; }
  try { const classroomId = param(req, "classroomId"); await requireClassroomTeacher(classroomId, actorId); const data = await prisma.classroom.update({ where: { id: classroomId }, data: parsed.data }); res.json({ data }); }
  catch (error) { res.status(isForbidden(error) ? 403 : 500).json({ error: isForbidden(error) ? "Teacher access required." : "Could not update classroom.", code: isForbidden(error) ? "FORBIDDEN" : "UPDATE_FAILED" }); }
}

export async function rotateJoinCode(req: AuthRequest, res: Response) {
  const actorId = userId(req, res); if (!actorId) return;
  const code = createJoinCode();
  try {
    const classroomId = param(req, "classroomId");
    await requireClassroomTeacher(classroomId, actorId);
    const data = await prisma.$transaction(async tx => {
      const classroom = await tx.classroom.update({ where: { id: classroomId }, data: { joinCodeHash: hashJoinCode(code), joinCodeLast4: joinCodeLast4(code), joinCodeCreatedAt: new Date() } });
      await tx.auditLog.create({ data: { classroomId: classroom.id, actorId, action: "JOIN_CODE_ROTATED", targetType: "CLASSROOM", targetId: classroom.id } });
      return classroom;
    });
    const { joinCodeHash: _hash, ...safeClassroom } = data;
    res.json({ data: { classroom: safeClassroom, joinCode: code, invitePath: `/join/${code}` } });
  } catch (error) { res.status(isForbidden(error) ? 403 : 500).json({ error: isForbidden(error) ? "Teacher access required." : "Could not rotate join link.", code: isForbidden(error) ? "FORBIDDEN" : "ROTATE_FAILED" }); }
}

export async function requestJoin(req: AuthRequest, res: Response) {
  const actorId = userId(req, res); if (!actorId) return;
  const parsed = parseOrRespond(requestJoinSchema, req.body); if ("error" in parsed) { res.status(400).json({ error: parsed.error, code: "VALIDATION_ERROR" }); return; }
  const user = await ensureLocalUser(req);
  if (user.accountRole !== AccountRole.STUDENT) { res.status(403).json({ error: "Only student accounts can request to join a classroom.", code: "STUDENT_ACCOUNT_REQUIRED" }); return; }
  const classroom = await prisma.classroom.findFirst({ where: { joinCodeHash: hashJoinCode(parsed.data.code), allowJoinRequests: true, OR: [{ joinCodeExpiresAt: null }, { joinCodeExpiresAt: { gt: new Date() } }] }, select: { id: true, name: true, courseCode: true } });
  if (!classroom) { res.status(404).json({ error: "This class link is invalid or no longer accepting requests.", code: "INVALID_JOIN_LINK" }); return; }
  const active = await prisma.classroomMembership.findFirst({ where: { classroomId: classroom.id, userId: actorId, status: MembershipStatus.ACTIVE } });
  if (active) { res.json({ data: { status: "ALREADY_MEMBER", classroom } }); return; }
  const existing = await prisma.classroomJoinRequest.findUnique({ where: { classroomId_studentId: { classroomId: classroom.id, studentId: actorId } } });
  if (existing?.status === JoinRequestStatus.PENDING) { res.json({ data: { id: existing.id, status: existing.status, classroom } }); return; }
  if (existing) {
    const claimed = await prisma.classroomJoinRequest.updateMany({ where: { id: existing.id, status: existing.status }, data: { status: JoinRequestStatus.PENDING, note: parsed.data.note, requestedAt: new Date(), reviewedAt: null, reviewedById: null } });
    if (claimed.count !== 1) { res.status(409).json({ error: "Request changed. Please refresh and try again.", code: "REQUEST_CHANGED" }); return; }
  }
  const request = existing ? await prisma.classroomJoinRequest.findUniqueOrThrow({ where: { id: existing.id } }) : await prisma.classroomJoinRequest.create({ data: { classroomId: classroom.id, studentId: actorId, note: parsed.data.note } });
  res.status(201).json({ data: { id: request.id, status: request.status, classroom } });
}

export async function listJoinRequests(req: AuthRequest, res: Response) {
  const actorId = userId(req, res); if (!actorId) return;
  try { const classroomId = param(req, "classroomId"); await requireClassroomTeacher(classroomId, actorId); const data = await prisma.classroomJoinRequest.findMany({ where: { classroomId }, include: { student: { select: { id: true, email: true, fullName: true } } }, orderBy: { requestedAt: "desc" } }); res.json({ data }); }
  catch (error) { res.status(isForbidden(error) ? 403 : 500).json({ error: "Could not load requests.", code: isForbidden(error) ? "FORBIDDEN" : "REQUESTS_FAILED" }); }
}

export async function reviewJoinRequest(req: AuthRequest, res: Response, status: "APPROVED" | "REJECTED") {
  const actorId = userId(req, res); if (!actorId) return;
  try {
    const request = await prisma.classroomJoinRequest.findUnique({ where: { id: param(req, "requestId") } });
    if (!request) { res.status(404).json({ error: "Join request not found.", code: "NOT_FOUND" }); return; }
    await requireClassroomTeacher(request.classroomId, actorId);
    const result = await prisma.$transaction(async tx => {
      const claimed = await tx.classroomJoinRequest.updateMany({ where: { id: request.id, status: JoinRequestStatus.PENDING }, data: { status, reviewedAt: new Date(), reviewedById: actorId } });
      if (claimed.count !== 1) throw new Error("REQUEST_NOT_PENDING");
      const current = request;
      if (status === JoinRequestStatus.APPROVED) await tx.classroomMembership.upsert({ where: { classroomId_userId: { classroomId: current.classroomId, userId: current.studentId } }, create: { classroomId: current.classroomId, userId: current.studentId, role: ClassroomRole.STUDENT }, update: { role: ClassroomRole.STUDENT, status: MembershipStatus.ACTIVE, removedAt: null, joinedAt: new Date() } });
      await tx.auditLog.create({ data: { classroomId: current.classroomId, actorId, action: status === JoinRequestStatus.APPROVED ? "JOIN_REQUEST_APPROVED" : "JOIN_REQUEST_REJECTED", targetType: "JOIN_REQUEST", targetId: current.id } });
      return tx.classroomJoinRequest.findUniqueOrThrow({ where: { id: current.id } });
    });
    if (status === JoinRequestStatus.APPROVED) {
      // Approval has committed. The worker sweep retries any slot reconciliation that could not finish here.
      await reconcileStudentSlots({ classroomId: request.classroomId }).catch(() => {
        console.error("Could not reconcile slots after student approval", { classroomId: request.classroomId });
      });
    }
    res.json({ data: result });
  } catch (error) { const conflict = error instanceof Error && error.message === "REQUEST_NOT_PENDING"; res.status(conflict ? 409 : isForbidden(error) ? 403 : 500).json({ error: conflict ? "This request has already been reviewed." : "Could not review request.", code: conflict ? "REQUEST_ALREADY_REVIEWED" : isForbidden(error) ? "FORBIDDEN" : "REVIEW_FAILED" }); }
}

export async function cancelJoinRequest(req: AuthRequest, res: Response) {
  const actorId = userId(req, res); if (!actorId) return;
  const request = await prisma.classroomJoinRequest.findFirst({ where: { id: param(req, "requestId"), studentId: actorId, status: JoinRequestStatus.PENDING } });
  if (!request) { res.status(404).json({ error: "Pending join request not found.", code: "NOT_FOUND" }); return; }
  const claimed = await prisma.classroomJoinRequest.updateMany({ where: { id: request.id, status: JoinRequestStatus.PENDING }, data: { status: JoinRequestStatus.CANCELLED } });
  if (claimed.count !== 1) { res.status(409).json({ error: "This request has already been reviewed.", code: "REQUEST_ALREADY_REVIEWED" }); return; }
  const data = await prisma.classroomJoinRequest.findUniqueOrThrow({ where: { id: request.id } });
  res.json({ data });
}

export async function listMembers(req: AuthRequest, res: Response) {
  const actorId = userId(req, res); if (!actorId) return;
  const classroomId = param(req, "classroomId");
  try {
    await requireClassroomTeacher(classroomId, actorId);
    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    const pageSize = req.query.pageSize === undefined ? 25 : Number(req.query.pageSize);
    if (!Number.isInteger(page) || page < 1 || page > 1000 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
      res.status(400).json({ error: "Invalid pagination.", code: "VALIDATION_ERROR" }); return;
    }
    const where = { classroomId, role: ClassroomRole.STUDENT, status: MembershipStatus.ACTIVE };
    const [total, members] = await prisma.$transaction([
      prisma.classroomMembership.count({ where }),
      prisma.classroomMembership.findMany({ where, select: { id: true, joinedAt: true, user: { select: { id: true, email: true, fullName: true } } }, orderBy: { joinedAt: "asc" }, skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    res.json({ data: members, pagination: { page, pageSize, total } });
  } catch (error) { res.status(isForbidden(error) ? 403 : 500).json({ error: "Could not load members.", code: isForbidden(error) ? "FORBIDDEN" : "MEMBERS_FAILED" }); }
}

export async function removeMember(req: AuthRequest, res: Response) {
  const actorId = userId(req, res); if (!actorId) return;
  const classroomId = param(req, "classroomId");
  const membershipId = param(req, "membershipId");
  try {
    await requireClassroomTeacher(classroomId, actorId);
    const result = await prisma.$transaction(async tx => {
      const membership = await tx.classroomMembership.findFirst({ where: { id: membershipId, classroomId, role: ClassroomRole.STUDENT, status: MembershipStatus.ACTIVE } });
      if (!membership) return false;
      const removed = await tx.classroomMembership.updateMany({ where: { id: membershipId, status: MembershipStatus.ACTIVE }, data: { status: MembershipStatus.REMOVED, removedAt: new Date() } });
      if (removed.count !== 1) return false;
      const unused = await tx.interviewAccessGrant.findMany({
        where: { participant: { studentId: membership.userId, assignment: { classroomId } }, revokedAt: null, attempts: { none: {} } },
        select: { id: true },
      });
      if (unused.length) await tx.interviewAccessGrant.updateMany({ where: { id: { in: unused.map(grant => grant.id) } }, data: { revokedAt: new Date() } });
      await tx.auditLog.create({ data: { classroomId, actorId, action: "MEMBER_REMOVED", targetType: "CLASSROOM_MEMBERSHIP", targetId: membershipId, metadata: { studentId: membership.userId } } });
      return true;
    });
    if (!result) { res.status(409).json({ error: "This student is no longer an active member.", code: "MEMBER_NOT_ACTIVE" }); return; }
    res.json({ data: { removed: true } });
  } catch (error) { res.status(isForbidden(error) ? 403 : 500).json({ error: "Could not remove this member.", code: isForbidden(error) ? "FORBIDDEN" : "REMOVE_FAILED" }); }
}
