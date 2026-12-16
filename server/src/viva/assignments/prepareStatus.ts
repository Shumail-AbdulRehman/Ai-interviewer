import type { PrepareStatus } from "../contracts/dto.js";
import { topicGuideSchema } from "../contracts/topicGuide.js";

type PrepareRecord = {
  classroomId: string;
  prepareStatus: PrepareStatus["status"];
  prepareStep: PrepareStatus["step"];
  prepareError: unknown;
  topicGuide: unknown;
  _count: { participants: number };
};

const steps = ["READ_PDF", "BUILD_GUIDE", "MAKE_AUDIO", "SCHEDULE", "PUBLISH"] as const;

function readPrepareError(error: unknown): PrepareStatus["error"] {
  if (typeof error !== "object" || error === null || !("code" in error) || !("message" in error)
    || typeof error.code !== "string" || typeof error.message !== "string") return null;
  const reason = error.code === "GUIDE_INVALID" && "reason" in error && typeof error.reason === "string"
    ? error.reason.trim().slice(0, 180)
    : undefined;
  return { code: error.code, message: error.message, ...(reason ? { reason } : {}) };
}

export function toPrepareStatus(record: PrepareRecord): PrepareStatus {
  const { prepareStatus: status, prepareStep: step } = record;
  const current = status === "READY" || step === "DONE" ? steps.length : step === null ? -1 : steps.indexOf(step);
  const guide = topicGuideSchema.safeParse(record.topicGuide);
  const details = {
    READ_PDF: "Read the PDF",
    BUILD_GUIDE: guide.success ? `Found ${guide.data.topics.length} topics` : "Find topics",
    MAKE_AUDIO: "Preparing the opening questions",
    SCHEDULE: `Schedule ${record._count.participants} students`,
    PUBLISH: current === steps.length ? "Published" : "Publish",
  };

  return {
    classroomId: record.classroomId,
    studentCount: record._count.participants,
    status,
    step,
    steps: steps.map((key, index) => ({
      key,
      state: current < 0 || index > current ? "todo" : index < current ? "done" : "active",
      detail: details[key],
    })),
    error: status === "FAILED" || status === "PREPARING" ? readPrepareError(record.prepareError) : null,
  };
}
