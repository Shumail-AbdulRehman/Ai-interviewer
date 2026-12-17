import { createHash } from "node:crypto";
import { config } from "../../config/env.js";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { RESUME_WINDOW_MS } from "../../services/interviewPolicy.service.js";
import { VivaSocketError, type VivaSocketServices } from "../../websocket/viva.socket.js";
import { topicGuideSchema } from "../contracts/topicGuide.js";
import { completeAttempt } from "../jobs/completeAttempt.js";
import { studentInterviewAccess, studentInterviewSelect } from "../student/studentInterviews.js";
import { OFFLINE_TOTAL_MS, offlineAllowance, readDisconnections, type Disconnection } from "./offlineTime.js";
import * as policy from "./policy.js";
import { speechHints } from "./speechHints.js";
import type { SpeechHints } from "../../services/assemblyRealtimeStt.service.js";
import type { InterviewRecorder } from "../recording/recorder.js";
import { createSession, createSessionVoiceOutput, type SessionMessage, type SessionDeps } from "./session.js";

const LEASE_MS = 30_000;
/** If the server stops without warning, the student has at least this long after the lease to return. */
const CRASH_GRACE_MS = 30_000;
const SERIALIZATION_RETRIES = 3;
type Database = Pick<PrismaClient, "$transaction" | "assignmentInterviewAttempt" | "assignmentInterviewMessage">;
type ActivationInput = Parameters<VivaSocketServices["activate"]>[0];

function ticketInvalid() {
  return new VivaSocketError("TICKET_INVALID", "Session ticket expired. Request a new one.", true);
}

function sessionChanged() {
  return new VivaSocketError("SESSION_CHANGED", "The interview session changed. Please reconnect.", true);
}

/** While connected: the limit that holds if this server stops before it can save the disconnection. */
function connectedResumeUntil(disconnections: readonly Disconnection[], heardAt: Date, at: Date) {
  return new Date(Math.max(
    heardAt.getTime() + offlineAllowance(disconnections).returnWithinMs, at.getTime() + LEASE_MS + CRASH_GRACE_MS,
  ));
}

async function activate(
  db: Database, input: ActivationInput, now: () => Date, enabled: boolean,
) {
  // Viva freezes a topic guide. The legacy activation API also consumes the ticket but requires an assessment plan.
  const tokenHash = createHash("sha256").update(input.ticket).digest("hex");
  for (let retry = 0; ; retry++) {
    try {
      return await db.$transaction(async tx => {
        const at = now();
        const ticket = await tx.interviewSocketTicket.findFirst({
          where: { attemptId: input.attemptId, tokenHash, consumedAt: null, expiresAt: { gt: at } },
          select: { id: true, userId: true, purpose: true, expectedEpoch: true },
        });
        if (!ticket) throw ticketInvalid();
        // Use the reservation service's per-student lock and serialize the claim with reservation and revocation.
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${ticket.userId}::uuid FOR UPDATE`;
        const attempt = await tx.assignmentInterviewAttempt.findFirst({
          where: {
            id: input.attemptId,
            grant: { revokedAt: null },
            participant: {
              studentId: ticket.userId,
              assignment: {
                prepareStatus: "READY",
                classroom: { memberships: { some: { userId: ticket.userId, role: "STUDENT", status: "ACTIVE" } } },
              },
            },
          },
          include: {
            participant: {
              select: {
                student: { select: { fullName: true } },
                assignment: { select: { id: true, status: true, dueAt: true, title: true, guideVersion: true, topicGuide: true } },
                grants: studentInterviewSelect.grants,
              },
            },
          },
        });
        if (!attempt || attempt.socketEpoch !== ticket.expectedEpoch) throw ticketInvalid();
        const access = studentInterviewAccess(attempt.participant, at);
        if (access?.grant.id !== attempt.grantId) {
          throw ticketInvalid();
        }

        const { assignment } = attempt.participant;
        const resumed = ticket.purpose === "RESUME";
        let startedAt: Date;
        let finishBy: Date;
        let guide: ReturnType<typeof readGuide>;
        let startData: Prisma.AssignmentInterviewAttemptUpdateManyMutationInput = {};
        const socketLeaseExpiresAt = new Date(at.getTime() + LEASE_MS);
        let disconnections: Disconnection[] = [];
        const gate: Prisma.AssignmentInterviewAttemptWhereInput = {};
        if (resumed) {
          if (attempt.status !== "IN_PROGRESS" || !attempt.startedAt || !attempt.finishBy
            || !attempt.resumeUntil || attempt.resumeUntil <= at || attempt.finishBy <= at) {
            throw new VivaSocketError("RESUME_EXPIRED", "This interview can no longer be resumed.");
          }
          if (attempt.activeSocketId && attempt.socketLeaseExpiresAt && attempt.socketLeaseExpiresAt > at) {
            throw new VivaSocketError("SESSION_ALREADY_ACTIVE", "This interview is already open.", true);
          }
          Object.assign(gate, {
            finishBy: { gt: at },
            resumeUntil: { gt: at },
            OR: [{ activeSocketId: null }, { socketLeaseExpiresAt: null }, { socketLeaseExpiresAt: { lte: at } }],
          } satisfies Prisma.AssignmentInterviewAttemptWhereInput);
          startedAt = attempt.startedAt;
          finishBy = attempt.finishBy;
          guide = readGuide(attempt.assignmentSnapshot);
          disconnections = readDisconnections(attempt.disconnections);
          // A claim that was never released means that the server stopped. Then the last activity is the best guess.
          const lostAt = attempt.disconnectedAt ?? (attempt.activeSocketId ? attempt.lastActivityAt : null);
          if (lostAt && lostAt <= at) disconnections.push({ from: lostAt.getTime(), to: at.getTime() });
        } else {
          if (!enabled) throw new VivaSocketError("INTERVIEWS_UNAVAILABLE", "New interviews are unavailable.", true);
          if (attempt.status !== "CREATED" || !attempt.reservationExpiresAt || attempt.reservationExpiresAt <= at) {
            throw new VivaSocketError("RESERVATION_EXPIRED", "Your reservation expired. Request a new one.", true);
          }
          if (assignment.status !== "PUBLISHED" || access.window !== "open") {
            throw new VivaSocketError("INTERVIEW_WINDOW_CLOSED", "The interview window has closed.");
          }
          if (!access.available) {
            throw new VivaSocketError("ATTEMPT_ALREADY_USED", "This interview attempt has already been used.");
          }
          guide = readGuide(assignment.topicGuide);
          startedAt = at;
          // Offline time does not count, so the latest possible end includes all of it.
          finishBy = new Date(at.getTime() + policy.HARD_CLOSE_SEC * 1_000 + OFFLINE_TOTAL_MS);
          startData = {
            status: "IN_PROGRESS", startedAt, finishBy, slotConsumedAt: at,
            assignmentSnapshot: { assignmentId: assignment.id, title: assignment.title, guideVersion: assignment.guideVersion, topicGuide: guide },
            sessionPhase: "OPENING",
          };
        }
        const consumed = await tx.interviewSocketTicket.updateMany({
          where: { id: ticket.id, consumedAt: null, expiresAt: { gt: at } },
          data: { consumedAt: at },
        });
        if (consumed.count !== 1) throw ticketInvalid();
        const claimed = await tx.assignmentInterviewAttempt.updateMany({
          where: { id: attempt.id, socketEpoch: ticket.expectedEpoch, status: attempt.status, ...gate },
          data: {
            ...startData, activeSocketId: input.socketId, socketEpoch: { increment: 1 },
            socketLeaseExpiresAt, resumeUntil: connectedResumeUntil(disconnections, at, at), lastActivityAt: at,
            disconnections, disconnectedAt: null,
          },
        });
        if (claimed.count !== 1) throw sessionChanged();
        if (!resumed) await tx.assignmentParticipant.update({
          where: { id: attempt.participantId }, data: { status: "IN_PROGRESS" },
        });
        const studentFirstName = attempt.participant.student.fullName?.trim().split(/\s+/u)[0] || undefined;
        return { id: attempt.id, variety: { seed: attempt.participantId, round: attempt.attemptNumber - 1 }, epoch: ticket.expectedEpoch + 1, assignmentId: assignment.id, startedAt, claimedAt: at, disconnections, resumed, guide, studentFirstName };
      }, { isolationLevel: "Serializable", timeout: 10_000 });
    } catch (error) {
      if (!(error && typeof error === "object" && "code" in error && error.code === "P2034")) throw error;
      if (retry + 1 >= SERIALIZATION_RETRIES) {
        throw new VivaSocketError("ACTIVATION_BUSY", "Could not start the interview. Please retry.", true);
      }
    }
  }
}

function readGuide(snapshot: unknown) {
  const guide = topicGuideSchema.safeParse(
    snapshot && typeof snapshot === "object" && "topicGuide" in snapshot ? snapshot.topicGuide : snapshot,
  );
  if (!guide.success) throw new VivaSocketError("INTERVIEW_CONTEXT_UNAVAILABLE", "The interview topic guide is unavailable.");
  return guide.data;
}

type DefaultDeps = {
  db: Database;
  now(): Date;
  enabled: boolean;
  loadAudio(input: { assignmentId: string }): Promise<ReadonlyMap<string, Buffer>>;
  makeVoice: (send: SessionDeps["send"], clips: ReadonlyMap<string, Buffer>) => SessionDeps["voice"];
  openTranscript(...input: [...Parameters<SessionDeps["openTranscript"]>, hints: SpeechHints]): ReturnType<SessionDeps["openTranscript"]>;
  examine: SessionDeps["examine"];
  simplify: SessionDeps["simplify"];
  logger: SessionDeps["logger"];
  /** Left out when recording is off. */
  record?(input: { attemptId: string; sampleRate: number; startedAt: Date }): InterviewRecorder;
} & Pick<SessionDeps, "waits" | "examinerLanguage" | "examinerGender" | "speechScript" | "speechRate">;

export function createVivaSessionServices(deps: DefaultDeps): VivaSocketServices {
  const { db, now } = deps;
  return {
    now,
    logger: deps.logger,
    async activate(input) {
      const active = await activate(db, input, now, deps.enabled);
      const hints = speechHints(active.guide);
      const owner = { id: active.id, socketEpoch: active.epoch, activeSocketId: input.socketId, status: "IN_PROGRESS" } as const;
      const liveOwner = (at: Date) => ({ ...owner, socketLeaseExpiresAt: { gt: at } });

      async function append({ sequence, ...message }: SessionMessage) {
        await db.$transaction(async tx => {
          const at = now();
          const changed = await tx.assignmentInterviewAttempt.updateMany({
            where: { ...liveOwner(at), nextMessageSequence: sequence },
            data: {
              nextMessageSequence: { increment: 1 }, lastActivityAt: at,
              ...(message.kind === "QUESTION" ? { currentQuestionSequence: sequence } : {}),
            },
          });
          if (changed.count !== 1) throw sessionChanged();
          await tx.assignmentInterviewMessage.create({ data: { ...message, sequence, attemptId: active.id, createdAt: at } });
        });
      }

      // Spec 21 uses the interactive overload. Lock and fence the lease in that same transaction.
      const withClaim = async <T>(run: (tx: Prisma.TransactionClient) => Promise<T>) =>
        db.$transaction(async tx => {
          const at = now();
          const changed = await tx.assignmentInterviewAttempt.updateMany({
            where: liveOwner(at), data: { lastActivityAt: at },
          });
          if (changed.count !== 1) throw sessionChanged();
          return run(tx);
        });
      const complete = completeAttempt({ db: { $transaction: withClaim as Database["$transaction"] }, now });

      async function finish(reason: Parameters<SessionDeps["complete"]>[0]) {
        await complete({ attemptId: active.id, reason });
      }

      async function release(heardAt: Date | null) {
        const disconnectedAt = heardAt && new Date(Math.max(heardAt.getTime(), active.claimedAt.getTime()));
        const resumeUntil = disconnectedAt
          ? disconnectedAt.getTime() + offlineAllowance(active.disconnections).returnWithinMs
          : now().getTime() + RESUME_WINDOW_MS;
        await db.assignmentInterviewAttempt.updateMany({
          where: owner,
          data: { activeSocketId: null, socketLeaseExpiresAt: null, disconnectedAt, resumeUntil: new Date(resumeUntil) },
        });
      }

      return {
        async renew(heardAt) {
          const at = now();
          const changed = await db.assignmentInterviewAttempt.updateMany({
            where: liveOwner(at),
            data: {
              lastActivityAt: heardAt, socketLeaseExpiresAt: new Date(at.getTime() + LEASE_MS),
              resumeUntil: connectedResumeUntil(active.disconnections, heardAt, at),
            },
          });
          return changed.count === 1;
        },
        release,
        complete: finish,
        async createSession(send, close) {
          const [clips, messages] = await Promise.all([
            deps.loadAudio({ assignmentId: active.assignmentId }),
            active.resumed ? db.assignmentInterviewMessage.findMany({
              where: { attemptId: active.id },
              orderBy: { sequence: "asc" },
              select: { sequence: true, role: true, kind: true, content: true, topicId: true, move: true, liveVerdict: true, timing: true, createdAt: true },
            }) : [],
          ]);
          const recorder = deps.record?.({ attemptId: active.id, sampleRate: input.sampleRate, startedAt: active.startedAt });
          const speak: typeof send = recorder ? frame => { recorder.sent(frame); send(frame); } : send;
          return createSession({
            attemptId: active.id, guide: active.guide, startedAt: active.startedAt, disconnections: active.disconnections,
            resumed: active.resumed, sampleRate: input.sampleRate, messages, studentFirstName: active.studentFirstName,
            variety: active.variety,
          }, {
            send, close, recorder, voice: deps.makeVoice(speak, clips), append, complete: finish, release,
            openTranscript: (sampleRate, callbacks, signal) => deps.openTranscript(sampleRate, callbacks, signal, hints),
            examine: deps.examine, simplify: deps.simplify, policy, now, logger: deps.logger,
            waits: deps.waits, examinerLanguage: deps.examinerLanguage, examinerGender: deps.examinerGender, speechScript: deps.speechScript, speechRate: deps.speechRate,
            schedule(callback, delayMs) {
              const timer = setTimeout(callback, delayMs);
              return () => clearTimeout(timer);
            },
          });
        },
      };
    },
  };
}

const now = () => new Date();
export const vivaSocketServices: VivaSocketServices = {
  now,
  logger: console,
  async activate(input) {
    const [{ prisma }, { openContinuousStt }, { openAssemblyStt }, { examinerTurn, warmUp }, { simplify }, { loadAssignmentAudio }, { ttsProvider }, recording] =
      await Promise.all([
        import("../../lib/prisma.js"), import("../../services/elevenLabsRealtimeStt.service.js"),
        import("../../services/assemblyRealtimeStt.service.js"),
        import("./examinerTurn.default.js"), import("./simplify.default.js"), import("../audio/preparedAudio.default.js"), import("../audio/ttsProvider.default.js"),
        config.VIVA_RECORD_AUDIO ? import("../recording/recordingStore.default.js") : undefined,
      ]);
    void warmUp();
    return createVivaSessionServices({
      db: prisma, now, enabled: config.ASSIGNMENT_INTERVIEWS_ENABLED, logger: console,
      loadAudio: loadAssignmentAudio, examine: examinerTurn, simplify, speechRate: config.VIVA_SPEECH_RATE, record: recording?.recordInterview,
      openTranscript: (sampleRate, callbacks, signal, hints) => config.VIVA_LISTENING_PROVIDER === "assemblyai"
        ? openAssemblyStt(sampleRate, callbacks, signal, hints) : openContinuousStt(sampleRate, callbacks, signal),
      makeVoice: (send, clips) => createSessionVoiceOutput({
        send, clips, tts: ttsProvider, now, logger: console,
        examinerLanguage: config.VIVA_EXAMINER_LANGUAGE, gender: config.VIVA_EXAMINER_GENDER, script: config.VIVA_SPEECH_SCRIPT,
        speechRate: config.VIVA_SPEECH_RATE,
      }),
      waits: {
        finishedMs: config.VIVA_WAIT_FINISHED_MS, unsureMs: config.VIVA_WAIT_UNSURE_MS,
        unfinishedMs: config.VIVA_WAIT_UNFINISHED_MS, maxMs: config.VIVA_WAIT_MAX_MS,
      },
      examinerLanguage: config.VIVA_EXAMINER_LANGUAGE,
      examinerGender: config.VIVA_EXAMINER_GENDER, speechScript: config.VIVA_SPEECH_SCRIPT,
    }).activate(input);
  },
};
