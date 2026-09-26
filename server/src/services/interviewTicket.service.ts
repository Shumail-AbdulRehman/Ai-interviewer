import { createHash, randomBytes } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { InterviewTicketPurpose } from "../generated/prisma/enums.js";

function hash(token: string) { return createHash("sha256").update(token).digest("hex"); }

export async function issueInterviewTicket(attemptId: string, userId: string, purpose: InterviewTicketPurpose = InterviewTicketPurpose.START, expectedEpoch = 0) {
  const token = randomBytes(32).toString("base64url");
  await prisma.interviewSocketTicket.create({ data: { attemptId, userId, purpose, expectedEpoch, tokenHash: hash(token), expiresAt: new Date(Date.now() + 60 * 1000) } });
  return token;
}

export async function consumeInterviewTicket(attemptId: string, userId: string, token: string) {
  const ticket = await prisma.interviewSocketTicket.findFirst({ where: { attemptId, userId, tokenHash: hash(token), consumedAt: null, expiresAt: { gt: new Date() } } });
  if (!ticket) return false;
  const result = await prisma.interviewSocketTicket.updateMany({ where: { id: ticket.id, consumedAt: null }, data: { consumedAt: new Date() } });
  return result.count === 1;
}
