import type { QueueOptions } from "pg-boss";
import { Prisma } from "../../generated/prisma/client.js";
import type { createPreparedAudioStore } from "../audio/preparedAudio.js";
import { topicGuideSchema } from "../contracts/topicGuide.js";
import { TopicGuideError, type generateTopicGuide } from "../guide/generateTopicGuide.js";
import { splitPdfSections } from "../guide/pdfSections.js";
import { prepareAssignmentPayloadSchema } from "../queues.js";
import type { scheduleStudents } from "../schedule/scheduleStudents.js";

const assignmentSelect = {
  title: true,
  version: true,
  prepareStatus: true,
  prepareStep: true,
  prepareAttempts: true,
  prepareError: true,
  topicGuide: true,
  minDurationMinutes: true,
  maxDurationMinutes: true,
  assets: {
    where: { ownerType: "ASSIGNMENT", mimeType: "application/pdf", deletedAt: null },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 1,
    select: { cloudinaryPublicId: true },
  },
} as const satisfies Prisma.AssignmentSelect;

type Assignment = Prisma.AssignmentGetPayload<{ select: typeof assignmentSelect }>;
type Step = NonNullable<Assignment["prepareStep"]>;
type ActiveStep = Exclude<Step, "DONE">;
type StepLog = { assignmentId: string; step: ActiveStep; durationMs: number };
type GuideFailureLog = {
  assignmentId: string;
  step: Assignment["prepareStep"];
  attempt: number;
  code: "GUIDE_INVALID";
  validationIssues: TopicGuideError["validationIssues"];
};

export const MAX_PREPARE_ATTEMPTS = 3;

export const prepareAssignmentRetryOptions = {
  retryLimit: MAX_PREPARE_ATTEMPTS - 1,
  retryDelay: 30,
  retryBackoff: true,
  retryDelayMax: 120,
  // A live worker can finish download, guide generation and audio within this overall budget.
  expireInSeconds: 480,
  // A restarted worker can recover stale jobs without waiting for the full budget.
  heartbeatSeconds: 60,
} satisfies QueueOptions;

type PrepareDelivery = { signal: AbortSignal; retryCount: number; retryLimit: number };

const errorMessages = {
  PDF_NO_TEXT: "This PDF has too little selectable text. Upload a text-based PDF.",
  GUIDE_INVALID: "Could not generate a valid topic guide. Please try again.",
  TTS_FAILED: "Could not prepare the interview audio. Please try again.",
  UNKNOWN: "Could not prepare the interview. Please try again.",
} as const;

export type PrepareAssignmentErrorCode = keyof typeof errorMessages;

export type PrepareAssignmentDeps = Pick<ReturnType<typeof createPreparedAudioStore>, "ensureGlobalPhrases" | "prepareAssignmentAudio"> & {
  db: {
    assignment: {
      findUnique(args: { where: { id: string }; select: typeof assignmentSelect }): Promise<Assignment | null>;
      updateMany(args: {
        where: Prisma.AssignmentWhereInput;
        data: Prisma.AssignmentUpdateManyMutationInput;
      }): Promise<{ count: number }>;
    };
  };
  downloadPdf(publicId: string): Promise<Buffer>;
  extractPages(buffer: Buffer): Promise<Exclude<Parameters<typeof splitPdfSections>[0], string>>;
  generateTopicGuide: ReturnType<typeof generateTopicGuide>;
  scheduleStudents: ReturnType<typeof scheduleStudents>;
  now(): Date;
  logger: {
    info(message: string, step: StepLog): void;
    error(message: string, failure: GuideFailureLog): void;
  };
};

function errorCode(error: unknown): PrepareAssignmentErrorCode {
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
  switch (code) {
    case "PDF_NO_TEXT":
    case "GUIDE_INVALID":
    case "TTS_FAILED":
      return code;
    default:
      return "UNKNOWN";
  }
}

export function createPrepareAssignment(deps: PrepareAssignmentDeps) {
  const { db, now } = deps;
  const running = new Map<string, { signal?: AbortSignal }>();

  async function prepare(assignmentId: string, delivery?: PrepareDelivery) {
    const assignment = await db.assignment.findUnique({ where: { id: assignmentId }, select: assignmentSelect });
    if (assignment?.prepareStatus !== "PREPARING") return;

    const { version, prepareAttempts } = assignment;
    let step = assignment.prepareStep;
    let hasError = assignment.prepareError !== null;

    async function update(data: Prisma.AssignmentUpdateManyMutationInput) {
      delivery?.signal.throwIfAborted();
      const { count } = await db.assignment.updateMany({
        where: {
          id: assignmentId,
          version,
          prepareStatus: "PREPARING",
          prepareAttempts,
          prepareStep: step,
        },
        data,
      });
      return count === 1;
    }

    async function advance(next: Step, data?: Prisma.AssignmentUpdateManyMutationInput) {
      if (!await update({ ...data, prepareStep: next, ...(hasError ? { prepareError: Prisma.DbNull } : {}) })) return false;
      step = next;
      hasError = false;
      return true;
    }

    async function time<T>(activeStep: ActiveStep, work: () => Promise<T>): Promise<T> {
      delivery?.signal.throwIfAborted();
      const start = now().getTime();
      try {
        return await work();
      } finally {
        deps.logger.info("Viva assignment preparation step", { assignmentId, step: activeStep, durationMs: now().getTime() - start });
      }
    }

    try {
      if (delivery && delivery.retryCount > 0 && !hasError) {
        if (!await update({ prepareError: {
          code: "PREPARE_INTERRUPTED",
          message: "Preparation was interrupted. Viva is resuming it automatically.",
        } })) return;
        hasError = true;
      }
      const stored = topicGuideSchema.safeParse(assignment.topicGuide);
      let guide = stored.data;
      if (step === null && !await advance("READ_PDF")) return;
      if (step === "READ_PDF" || step === "BUILD_GUIDE") {
        if (guide) {
          if (!await advance("MAKE_AUDIO")) return;
        } else {
          // Sections live in memory until the guide is saved. A BUILD_GUIDE retry reads the PDF again.
          const sections = await time("READ_PDF", async () => {
            const pdf = assignment.assets[0];
            if (!pdf) throw new Error("Assignment PDF is missing.");
            const pages = await deps.extractPages(await deps.downloadPdf(pdf.cloudinaryPublicId));
            if (!pages.some(page => page.text.trim())) {
              throw Object.assign(new Error(errorMessages.PDF_NO_TEXT), { code: "PDF_NO_TEXT" });
            }
            return splitPdfSections(pages);
          });
          if (step === "READ_PDF" && !await advance("BUILD_GUIDE")) return;
          const result = await time("BUILD_GUIDE", () => deps.generateTopicGuide({
            ...sections,
            title: assignment.title,
            minDurationMinutes: assignment.minDurationMinutes ?? 5,
            maxDurationMinutes: assignment.maxDurationMinutes,
          }));
          guide = result.guide;
          if (!await advance("MAKE_AUDIO", {
            topicGuide: guide,
            guideVersion: { increment: 1 },
            guideModel: result.model,
            guidePromptVersion: result.promptVersion,
          })) return;
        }
      }

      if (step === "MAKE_AUDIO") {
        const savedGuide = guide;
        await time("MAKE_AUDIO", async () => {
          if (!savedGuide) throw new TopicGuideError();
          await deps.ensureGlobalPhrases();
          await deps.prepareAssignmentAudio({ assignmentId, guide: savedGuide });
        });
        if (!await advance("SCHEDULE")) return;
      }

      if (step === "SCHEDULE") {
        // Jobs started before the grant change can still resume from this checkpoint.
        if (!await time("SCHEDULE", () => advance("PUBLISH"))) return;
      }

      if (step === "PUBLISH") {
        await time("PUBLISH", () => deps.scheduleStudents({
          assignmentId,
          publish: { version, prepareAttempts, signal: delivery?.signal },
        }));
      }
    } catch (error) {
      delivery?.signal.throwIfAborted();
      const code = errorCode(error);
      const finalDelivery = delivery && delivery.retryCount >= delivery.retryLimit;
      const terminal = code === "PDF_NO_TEXT"
        || finalDelivery || prepareAttempts + 1 >= MAX_PREPARE_ATTEMPTS;
      const guideFailure = error instanceof TopicGuideError ? error : undefined;
      if (guideFailure) {
        deps.logger.error(errorMessages.GUIDE_INVALID, {
          assignmentId, step, attempt: prepareAttempts + 1,
          code: guideFailure.code, validationIssues: guideFailure.validationIssues,
        });
      }
      const reason = guideFailure?.reason;
      const recorded = await update({
        prepareAttempts: { increment: 1 },
        ...(terminal ? { prepareStatus: "FAILED" } : {}),
        prepareError: { code, message: errorMessages[code], ...(reason ? { reason } : {}) },
      });
      // A checkpoint may have committed before its write response was lost. Retry from the saved step.
      if (!recorded || !terminal) throw error;
    }
  }

  return async (data: unknown, delivery?: PrepareDelivery) => {
    const { assignmentId } = prepareAssignmentPayloadSchema.parse(data);
    const previous = running.get(assignmentId);
    if (previous && !previous.signal?.aborted) return;
    const run = { signal: delivery?.signal };
    running.set(assignmentId, run);
    try {
      delivery?.signal.throwIfAborted();
      await prepare(assignmentId, delivery);
    } finally {
      if (running.get(assignmentId) === run) running.delete(assignmentId);
    }
  };
}
