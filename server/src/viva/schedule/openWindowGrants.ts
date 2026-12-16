import type { Prisma } from "../../generated/prisma/client.js";
import { InterviewAccessGrantType } from "../../generated/prisma/enums.js";

type Participant = {
  id: string;
  assignedAt: Date;
  grants: readonly { type: InterviewAccessGrantType }[];
};

export function openWindowGrantRows(
  participants: readonly Participant[],
  publishedAt: Date,
  deadline: Date,
): Prisma.InterviewAccessGrantCreateManyInput[] {
  const rows: Prisma.InterviewAccessGrantCreateManyInput[] = [];
  for (const { id, assignedAt, grants } of participants) {
    if (grants.some(grant => grant.type === InterviewAccessGrantType.ORIGINAL)) continue;
    const opensAt = assignedAt > publishedAt ? assignedAt : publishedAt;
    if (opensAt >= deadline) continue;
    rows.push({
      participantId: id,
      type: InterviewAccessGrantType.ORIGINAL,
      opensAt,
      closesAt: deadline,
      slotStartsAt: null,
      maxAttempts: 1,
    });
  }
  return rows;
}
