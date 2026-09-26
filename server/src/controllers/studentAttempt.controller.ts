import type { Response } from "express";
import type { AuthRequest } from "../middlewares/auth.middleware.js";
import { prisma } from "../lib/prisma.js";
import { InterviewAttemptStatus, InterviewTicketPurpose } from "../generated/prisma/enums.js";
import { issueInterviewTicket } from "../services/interviewTicket.service.js";
import { config } from "../config/env.js";

function id(req: AuthRequest) { const value = req.params.attemptId; return Array.isArray(value) ? value[0] ?? "" : value ?? ""; }
async function owned(attemptId: string, studentId: string) {
  return prisma.assignmentInterviewAttempt.findFirst({ where: { id: attemptId, participant: { studentId, assignment: { classroom: { memberships: { some: { userId: studentId, role: "STUDENT", status: "ACTIVE" } } } } } }, include: { participant: { select: { assignmentId: true } } } });
}
function unavailable(res: Response) { res.status(503).json({ error: "Assignment interviews are not available yet.", code: "INTERVIEWS_UNAVAILABLE" }); }

export async function getStudentAttempt(req: AuthRequest, res: Response) {
  if (!req.user || req.user.accountRole !== "STUDENT") { res.status(403).json({ error: "Student account required.", code: "STUDENT_ACCOUNT_REQUIRED" }); return; }
  const attempt = await owned(id(req), req.user.id);
  if (!attempt) { res.status(404).json({ error: "Attempt not found.", code: "NOT_FOUND" }); return; }
  res.json({ data: { id: attempt.id, assignmentId: attempt.participant.assignmentId, status: attempt.status, attemptNumber: attempt.attemptNumber, startedAt: attempt.startedAt, finishBy: attempt.finishBy, reservationExpiresAt: attempt.reservationExpiresAt, resumeUntil: attempt.resumeUntil, interviewsAvailable: config.ASSIGNMENT_INTERVIEWS_ENABLED || attempt.status === InterviewAttemptStatus.IN_PROGRESS || attempt.status === InterviewAttemptStatus.COMPLETING } });
}

export async function issueStudentAttemptTicket(req: AuthRequest, res: Response) {
  if (!req.user || req.user.accountRole !== "STUDENT") { res.status(403).json({ error: "Student account required.", code: "STUDENT_ACCOUNT_REQUIRED" }); return; }
  const attempt = await owned(id(req), req.user.id);
  if (!attempt) { res.status(404).json({ error: "Attempt not found.", code: "NOT_FOUND" }); return; }
  if (!config.ASSIGNMENT_INTERVIEWS_ENABLED && attempt.status === InterviewAttemptStatus.CREATED) { unavailable(res); return; }
  const now = new Date();
  if (attempt.status === InterviewAttemptStatus.CREATED && (!attempt.reservationExpiresAt || attempt.reservationExpiresAt <= now)) { res.status(409).json({ error: "Reservation expired. Return to the assignment and try again.", code: "RESERVATION_EXPIRED" }); return; }
  if ((attempt.status === InterviewAttemptStatus.IN_PROGRESS || attempt.status === InterviewAttemptStatus.COMPLETING) && (!attempt.resumeUntil || attempt.resumeUntil <= now || (attempt.status === InterviewAttemptStatus.IN_PROGRESS && (!attempt.finishBy || attempt.finishBy <= now)))) { res.status(409).json({ error: "Resume window expired.", code: "RESUME_EXPIRED" }); return; }
  if (attempt.status !== InterviewAttemptStatus.CREATED && attempt.status !== InterviewAttemptStatus.IN_PROGRESS && attempt.status !== InterviewAttemptStatus.COMPLETING) { res.status(409).json({ error: "This attempt cannot start or resume.", code: "ATTEMPT_TERMINAL" }); return; }
  const purpose = attempt.status === InterviewAttemptStatus.CREATED ? InterviewTicketPurpose.START : InterviewTicketPurpose.RESUME;
  const token = await issueInterviewTicket(attempt.id, req.user.id, purpose, attempt.socketEpoch);
  res.json({ data: { ticket: token, expiresInSeconds: 60, purpose } });
}

export async function takeOverStudentAttempt(req: AuthRequest, res: Response) {
  if (!req.user || req.user.accountRole !== "STUDENT") { res.status(403).json({ error: "Student account required.", code: "STUDENT_ACCOUNT_REQUIRED" }); return; }
  const attempt = await owned(id(req), req.user.id);
  if (!attempt) { res.status(404).json({ error: "Attempt not found.", code: "NOT_FOUND" }); return; }
  if (attempt.status !== InterviewAttemptStatus.IN_PROGRESS && attempt.status !== InterviewAttemptStatus.COMPLETING) { res.status(409).json({ error: "Only an active interview can move to this tab.", code: "INVALID_STATUS" }); return; }
  const now = new Date();
  if (!attempt.resumeUntil || attempt.resumeUntil <= now || (attempt.status === InterviewAttemptStatus.IN_PROGRESS && (!attempt.finishBy || attempt.finishBy <= now))) { res.status(409).json({ error: "Resume window expired.", code: "RESUME_EXPIRED" }); return; }
  const updated = await prisma.assignmentInterviewAttempt.updateMany({ where: { id: attempt.id, status: attempt.status, socketEpoch: attempt.socketEpoch }, data: { socketEpoch: { increment: 1 }, activeSocketId: null, socketLeaseExpiresAt: null } });
  if (updated.count !== 1) { res.status(409).json({ error: "Session changed. Reload and try again.", code: "SESSION_CHANGED" }); return; }
  await prisma.interviewSocketTicket.updateMany({ where: { attemptId: attempt.id, consumedAt: null }, data: { expiresAt: new Date() } });
  res.json({ data: { ready: true } });
}

export async function endStudentAttempt(req: AuthRequest, res: Response) {
  if (!req.user || req.user.accountRole !== "STUDENT") { res.status(403).json({ error: "Student account required.", code: "STUDENT_ACCOUNT_REQUIRED" }); return; }
  const attempt = await owned(id(req), req.user.id);
  if (!attempt) { res.status(404).json({ error: "Attempt not found.", code: "NOT_FOUND" }); return; }
  if (attempt.status === InterviewAttemptStatus.ABANDONED || attempt.status === InterviewAttemptStatus.CANCELLED) { res.json({ data: { status: attempt.status } }); return; }
  if (attempt.status !== InterviewAttemptStatus.CREATED && attempt.status !== InterviewAttemptStatus.IN_PROGRESS) { res.status(409).json({ error: "This attempt has already ended.", code: "ATTEMPT_TERMINAL" }); return; }
  const terminalStatus = attempt.status === InterviewAttemptStatus.CREATED ? InterviewAttemptStatus.CANCELLED : InterviewAttemptStatus.ABANDONED;
  const claimed = await prisma.assignmentInterviewAttempt.updateMany({ where: { id: attempt.id, status: attempt.status }, data: { status: terminalStatus, endedAt: new Date(), activeSocketId: null, socketLeaseExpiresAt: null, socketEpoch: { increment: 1 } } });
  if (claimed.count !== 1) { res.status(409).json({ error: "Attempt changed. Reload and try again.", code: "ATTEMPT_CHANGED" }); return; }
  res.json({ data: { status: terminalStatus } });
}
