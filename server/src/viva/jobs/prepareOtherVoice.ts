import type { Prisma } from "../../generated/prisma/client.js";
import { topicGuideSchema } from "../contracts/topicGuide.js";
import type { createPreparedAudioStore } from "../audio/preparedAudio.js";

type Deps = Pick<ReturnType<typeof createPreparedAudioStore>, "ensureGlobalPhrases" | "prepareAssignmentAudio"> & {
  now(): Date;
  db: {
    assignment: {
      findMany(args: {
        where: Prisma.AssignmentWhereInput;
        select: { id: true; guideVersion: true; topicGuide: true };
      }): Promise<{ id: string; guideVersion: number; topicGuide: Prisma.JsonValue }[]>;
    };
  };
};

/**
 * Recordings belong to one voice. Assignments that were prepared with another one, before the speech service
 * was changed or by a server that uses the other service, get theirs here. What exists already is kept.
 */
export function createPrepareOtherVoice({ db, now, ensureGlobalPhrases, prepareAssignmentAudio }: Deps) {
  // The guide version that has its recordings, per assignment.
  const done = new Map<string, number>();
  let phrases = false;
  return async (): Promise<number> => {
    if (!phrases) {
      await ensureGlobalPhrases();
      phrases = true;
    }
    const ready = await db.assignment.findMany({
      where: {
        prepareStatus: "READY", status: "PUBLISHED", dueAt: { gt: now() },
        NOT: { OR: [...done].map(([id, guideVersion]) => ({ id, guideVersion })) },
      },
      select: { id: true, guideVersion: true, topicGuide: true },
    });
    for (const { id, guideVersion, topicGuide } of ready) {
      const guide = topicGuideSchema.safeParse(topicGuide);
      if (guide.success) await prepareAssignmentAudio({ assignmentId: id, guide: guide.data });
      done.set(id, guideVersion);
    }
    return ready.length;
  };
}
