import { Prisma } from "../../generated/prisma/client.js";
import type {
  AssetOwnerType, AssignmentStatus, AssignmentPrepareStatus, ClassroomRole, MembershipStatus,
} from "../../generated/prisma/enums.js";
import type { deletionOperation, uploadStagedPrivateAsset } from "../../services/assetOperations.service.js";
import type { AssignmentSummary, CreateAssignmentBody, PdfUploadResponse } from "../contracts/dto.js";
import { prepareAssignmentPayloadSchema, VIVA_PREPARE_QUEUE, type PrepareAssignmentPayload } from "../queues.js";
import { toPrepareStatus } from "./prepareStatus.js";

const assignmentSelect = {
  id: true,
  classroomId: true,
  status: true,
  version: true,
  interviewFrom: true,
  prepareStatus: true,
  prepareStep: true,
  prepareError: true,
  topicGuide: true,
  _count: { select: { participants: true } },
} as const satisfies Prisma.AssignmentSelect;

type AssignmentRecord = Prisma.AssignmentGetPayload<{ select: typeof assignmentSelect }>;
type AssetFilter = { assignmentId: string; ownerType: AssetOwnerType; mimeType: string; deletedAt: null };
type AssignmentFilter = { id: string; status: AssignmentStatus; version: number; prepareStatus: AssignmentPrepareStatus | null };

type AssignmentTransaction = {
  assignment: {
    findUnique(args: { where: { id: string }; select: typeof assignmentSelect }): Promise<AssignmentRecord | null>;
    updateMany(args: { where: AssignmentFilter; data: Prisma.AssignmentUpdateManyMutationInput }): Promise<{ count: number }>;
  };
  storedAsset: {
    findMany(args: { where: AssetFilter; select: { cloudinaryPublicId: true } }): Promise<{ cloudinaryPublicId: string }[]>;
    updateMany(args: { where: AssetFilter; data: { deletedAt: Date } }): Promise<{ count: number }>;
    create(args: { data: Prisma.StoredAssetUncheckedCreateInput }): Promise<unknown>;
  };
  assetOperation: {
    createMany(args: { data: Prisma.AssetOperationCreateManyInput[] }): Promise<{ count: number }>;
    updateMany(args: { where: Prisma.AssetOperationWhereInput; data: { status: "COMMITTED" } }): Promise<{ count: number }>;
  };
};

export type PrepareQueueSender = (queue: typeof VIVA_PREPARE_QUEUE, payload: PrepareAssignmentPayload) => Promise<string | null>;

export type VivaAssignmentDeps = {
  db: {
    assignment: AssignmentTransaction["assignment"] & {
      create(args: { data: Prisma.AssignmentUncheckedCreateInput; select: { id: true } }): Promise<{ id: string }>;
    };
    classroomMembership: {
      findMany(args: { where: { classroomId: string; role: ClassroomRole; status: MembershipStatus }; select: { userId: true } }):
        Promise<{ userId: string }[]>;
    };
    $transaction<T>(work: (tx: AssignmentTransaction) => Promise<T>): Promise<T>;
  };
  canTeach(classroomId: string, userId: string): Promise<boolean>;
  timezone: string;
  now(): Date;
  extractText(buffer: Buffer): Promise<string>;
  countPages(buffer: Buffer): Promise<number>;
  stageUpload: typeof uploadStagedPrivateAsset;
  abandonUpload(operationId: string): Promise<void>;
  deletionOperation: typeof deletionOperation;
  send: PrepareQueueSender;
};

type AssignmentErrorCode = "FORBIDDEN" | "NOT_FOUND" | "INVALID_STUDENTS" | "PDF_REQUIRED"
  | "PDF_NO_TEXT" | "PDF_TEXT_UNREADABLE" | "ASSIGNMENT_LOCKED" | "ASSIGNMENT_CHANGED" | "PREPARE_QUEUE_UNAVAILABLE";

export class VivaAssignmentError extends Error {
  constructor(public readonly code: AssignmentErrorCode, message: string) {
    super(message);
    this.name = "VivaAssignmentError";
  }
}

type AssignmentActor = { assignmentId: string; userId: string };
type PdfFile = { buffer: Buffer; originalname: string };

const pdfRequired = "Upload a valid assignment PDF before preparing the interview.";

function activePdf(assignmentId: string): AssetFilter {
  return { assignmentId, ownerType: "ASSIGNMENT", mimeType: "application/pdf", deletedAt: null };
}

function unchanged(assignment: AssignmentRecord): AssignmentFilter {
  const { id, status, version, prepareStatus } = assignment;
  return { id, status, version, prepareStatus };
}

function assignmentChanged() {
  return new VivaAssignmentError("ASSIGNMENT_CHANGED", "The assignment changed. Please try again.");
}

export function createVivaAssignmentService(deps: VivaAssignmentDeps) {
  const { db, timezone } = deps;

  async function requireTeacher(classroomId: string, userId: string) {
    if (!await deps.canTeach(classroomId, userId)) {
      throw new VivaAssignmentError("FORBIDDEN", "Teacher access required.");
    }
  }

  async function loadAssignment({ assignmentId, userId }: AssignmentActor) {
    const assignment = await db.assignment.findUnique({ where: { id: assignmentId }, select: assignmentSelect });
    if (!assignment?.interviewFrom) throw new VivaAssignmentError("NOT_FOUND", "Viva assignment not found.");
    await requireTeacher(assignment.classroomId, userId);
    return assignment;
  }

  async function create({ classroomId, userId, body }: {
    classroomId: string; userId: string; body: CreateAssignmentBody;
  }): Promise<AssignmentSummary> {
    await requireTeacher(classroomId, userId);
    const dueAt = new Date(body.deadline);
    const createdAt = deps.now();
    if (!(dueAt > createdAt)) {
      throw new VivaAssignmentError("ASSIGNMENT_CHANGED", "Choose a deadline in the future.");
    }
    const members = await db.classroomMembership.findMany({
      where: { classroomId, role: "STUDENT", status: "ACTIVE" },
      select: { userId: true },
    });
    const interviewFrom = createdAt.toISOString().slice(0, 10);
    const interviewTo = dueAt.toISOString().slice(0, 10);

    const { id } = await db.assignment.create({
      data: {
        classroomId,
        createdAt,
        title: body.title,
        instructions: "",
        status: "DRAFT",
        opensAt: createdAt,
        dueAt,
        // The existing Viva readers still identify assignments through these date-only fields.
        interviewFrom: new Date(interviewFrom),
        interviewTo: new Date(interviewTo),
        timezone,
        minDurationMinutes: 5,
        maxDurationMinutes: 10,
        participants: { createMany: { data: members.map(({ userId: studentId }) => ({ studentId, status: "UPCOMING" })) } },
      },
      select: { id: true },
    });

    return {
      id, classroomId, title: body.title, interviewFrom, interviewTo,
      topicCount: 0, prepareStatus: null, done: 0, total: members.length, missed: 0, median: null, state: "preparing",
    };
  }

  async function uploadPdf(actor: AssignmentActor, file: PdfFile | undefined): Promise<PdfUploadResponse> {
    const assignment = await loadAssignment(actor);
    const canReplaceAfterFailure = assignment.prepareStatus === "FAILED" && assignment.topicGuide === null
      && (assignment.prepareStep === "READ_PDF" || assignment.prepareStep === "BUILD_GUIDE");
    if (assignment.status !== "DRAFT" || (assignment.prepareStatus !== null && !canReplaceAfterFailure)) {
      throw new VivaAssignmentError("ASSIGNMENT_LOCKED", "The assignment PDF cannot be changed at this preparation step.");
    }
    if (!file || file.buffer.subarray(0, 5).toString() !== "%PDF-") {
      throw new VivaAssignmentError("PDF_REQUIRED", "Upload a valid assignment PDF.");
    }

    async function readPdf(buffer: Buffer) {
      const text = (await deps.extractText(buffer)).trim();
      if (text.length < 200) return { text, pages: 0 };
      return { text, pages: await deps.countPages(buffer) };
    }

    const { text, pages } = await readPdf(file.buffer).catch(() => {
      throw new VivaAssignmentError("PDF_TEXT_UNREADABLE", "This PDF could not be read. Upload a valid PDF with selectable text.");
    });
    if (text.length < 200) {
      throw new VivaAssignmentError("PDF_NO_TEXT", "This PDF has too little selectable text. Upload a text-based PDF.");
    }

    const { asset, operationId } = await deps.stageUpload({
      buffer: file.buffer,
      filename: file.originalname,
      mimeType: "application/pdf",
      folder: `ai-interviewer/classrooms/${assignment.classroomId}/assignments/${assignment.id}/materials`,
      ownerType: "ASSIGNMENT",
      ownerId: assignment.id,
    });

    try {
      await db.$transaction(async tx => {
        const claim = await tx.assignment.updateMany({
          where: unchanged(assignment),
          data: { version: { increment: 1 }, ...(canReplaceAfterFailure ? { prepareStep: "READ_PDF" } : {}) },
        });
        if (claim.count !== 1) throw assignmentChanged();

        const where = activePdf(assignment.id);
        const old = await tx.storedAsset.findMany({ where, select: { cloudinaryPublicId: true } });
        const now = deps.now();
        if (old.length) {
          await tx.storedAsset.updateMany({ where, data: { deletedAt: now } });
          await tx.assetOperation.createMany({ data: old.map(({ cloudinaryPublicId }) => deps.deletionOperation({
            publicId: cloudinaryPublicId, ownerType: "ASSIGNMENT", ownerId: assignment.id,
          })) });
        }
        const staged = await tx.assetOperation.updateMany({
          where: { id: operationId, status: "PENDING", expiresAt: { gt: now } },
          data: { status: "COMMITTED" },
        });
        if (staged.count !== 1) throw assignmentChanged();

        await tx.storedAsset.create({ data: {
          ownerType: "ASSIGNMENT",
          assignmentId: assignment.id,
          cloudinaryPublicId: asset.publicId,
          cloudinaryVersion: asset.version,
          resourceType: asset.resourceType,
          deliveryType: asset.deliveryType,
          originalFilename: file.originalname,
          mimeType: "application/pdf",
          byteSize: asset.bytes,
          sha256: asset.sha256,
          extractedText: text.slice(0, 30_000).replace(/[\uD800-\uDBFF]$/, ""),
        } });
      });
    } catch (error) {
      await deps.abandonUpload(operationId).catch(() => undefined);
      throw error;
    }

    return { pages, ok: true };
  }

  async function startPrepare(actor: AssignmentActor) {
    const assignment = await loadAssignment(actor);
    if (assignment.prepareStatus === "PREPARING" || assignment.prepareStatus === "READY") {
      return toPrepareStatus(assignment);
    }
    if (assignment.status !== "DRAFT") {
      throw new VivaAssignmentError("ASSIGNMENT_LOCKED", "Only a draft assignment can be prepared.");
    }

    const prepareStep = assignment.prepareStep ?? "READ_PDF";
    const claimed = await db.$transaction(async tx => {
      const assets = await tx.storedAsset.findMany({
        where: activePdf(assignment.id), select: { cloudinaryPublicId: true },
      });
      if (assets.length === 0) throw new VivaAssignmentError("PDF_REQUIRED", pdfRequired);

      const result = await tx.assignment.updateMany({
        where: unchanged(assignment),
        data: {
          version: { increment: 1 },
          prepareStatus: "PREPARING",
          prepareStep,
          prepareError: Prisma.DbNull,
          ...(assignment.prepareStatus === "FAILED" ? { prepareAttempts: 0 } : {}),
        },
      });
      return result.count === 1;
    });

    if (!claimed) {
      const latest = await loadAssignment(actor);
      if (latest.prepareStatus === "PREPARING" || latest.prepareStatus === "READY") return toPrepareStatus(latest);
      throw assignmentChanged();
    }

    const queueError = {
      code: "PREPARE_QUEUE_UNAVAILABLE",
      message: "Preparation could not be queued. Please try again.",
    } as const;
    try {
      const job = await deps.send(VIVA_PREPARE_QUEUE, prepareAssignmentPayloadSchema.parse({ assignmentId: assignment.id }));
      if (job === null) throw new Error(queueError.message);
    } catch {
      await db.assignment.updateMany({
        where: { ...unchanged(assignment), version: assignment.version + 1, prepareStatus: "PREPARING" },
        data: { prepareStatus: "FAILED", prepareError: queueError },
      });
      throw new VivaAssignmentError(queueError.code, queueError.message);
    }

    return toPrepareStatus({ ...assignment, prepareStatus: "PREPARING", prepareStep, prepareError: null });
  }

  async function getPrepareStatus(actor: AssignmentActor) {
    return toPrepareStatus(await loadAssignment(actor));
  }

  return { create, uploadPdf, startPrepare, getPrepareStatus };
}

export type VivaAssignmentService = ReturnType<typeof createVivaAssignmentService>;
