import { z } from "zod";
import { draftAssignmentBlueprintSchema } from "../services/assignmentBlueprintPolicy.service.js";

const date = z.coerce.date();

export const createClassroomSchema = z.object({
  name: z.string().trim().min(2).max(120),
  courseCode: z.string().trim().max(50).optional().nullable(),
  description: z.string().trim().max(4000).optional().nullable(),
  timezone: z.string().trim().min(1).max(80).default("Asia/Karachi"),
  joinCodeExpiresAt: date.optional().nullable(),
});

export const updateClassroomSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  courseCode: z.string().trim().max(50).optional().nullable(),
  description: z.string().trim().max(4000).optional().nullable(),
  timezone: z.string().trim().min(1).max(80).optional(),
  allowJoinRequests: z.boolean().optional(),
});

export const requestJoinSchema = z.object({
  code: z.string().trim().min(8).max(128),
  note: z.string().trim().max(300).optional(),
});

export const classroomIdSchema = z.object({ classroomId: z.string().cuid() });
export const joinRequestIdSchema = z.object({ requestId: z.string().cuid() });

const assignmentFields = z.object({
  title: z.string().trim().min(2).max(180),
  instructions: z.string().trim().max(20000).default("See the attached assignment-question PDF."),
  opensAt: date,
  dueAt: date,
  targetDurationMinutes: z.number().int().min(8).max(15).default(10),
  maxDurationMinutes: z.number().int().min(10).max(15).default(15),
  interviewLanguage: z.enum(["URDU_MIXED", "ENGLISH"]).default("URDU_MIXED"),
  blueprint: draftAssignmentBlueprintSchema.default({ schemaVersion: 1, learningObjectives: [], rubric: [], questionTracks: [] }),
});

export const assignmentInputSchema = assignmentFields.superRefine((value, ctx) => {
  if (value.opensAt >= value.dueAt) ctx.addIssue({ code: "custom", path: ["dueAt"], message: "Due time must be after opening time." });
  if (value.targetDurationMinutes > value.maxDurationMinutes) ctx.addIssue({ code: "custom", path: ["targetDurationMinutes"], message: "Target duration cannot exceed maximum duration." });
});

export const assignmentPatchSchema = assignmentFields.partial().extend({ expectedVersion: z.number().int().min(1) }).superRefine((value, ctx) => {
  if (value.opensAt && value.dueAt && value.opensAt >= value.dueAt) {
    ctx.addIssue({ code: "custom", path: ["dueAt"], message: "Due time must be after opening time." });
  }
  if (value.targetDurationMinutes && value.maxDurationMinutes && value.targetDurationMinutes > value.maxDurationMinutes) {
    ctx.addIssue({ code: "custom", path: ["targetDurationMinutes"], message: "Target duration cannot exceed maximum duration." });
  }
});
export const assignmentIdSchema = z.object({ assignmentId: z.string().cuid() });
export const addParticipantsSchema = z.object({ studentIds: z.array(z.string().uuid()).min(1).max(200) });
export const retakeSchema = z.object({
  opensAt: date,
  closesAt: date,
  reason: z.string().trim().max(500).optional(),
}).superRefine((value, ctx) => {
  if (value.opensAt >= value.closesAt) ctx.addIssue({ code: "custom", path: ["closesAt"], message: "Retake closing time must be after opening time." });
});

export const repositorySchema = z.object({
  repositoryUrl: z.string().url().max(2048).refine(url => /^https:\/\/(github\.com|gitlab\.com)\//i.test(url), "Use an HTTPS GitHub or GitLab URL.").optional().nullable(),
  expectedVersion: z.number().int().min(1),
});

export const attemptIdSchema = z.object({ attemptId: z.string().cuid() });
export const participantIdSchema = z.object({ participantId: z.string().cuid() });
export const primaryAttemptSchema = z.object({ attemptId: z.string().cuid() });

export function parseOrRespond<T>(schema: z.ZodType<T>, value: unknown): { data: T } | { error: string } {
  const result = schema.safeParse(value);
  return result.success ? { data: result.data } : { error: result.error.issues[0]?.message ?? "Invalid request." };
}
