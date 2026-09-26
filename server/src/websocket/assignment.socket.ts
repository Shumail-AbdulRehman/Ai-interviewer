import { randomUUID } from "node:crypto";
import { WebSocket, type RawData } from "ws";
import { pcm16ToWav } from "../utils/wav.js";
import type { InterviewAttemptStatus } from "../generated/prisma/enums.js";
import type { InterviewHistoryMessage, InterviewProgress } from "../services/assignmentInterviewer.service.js";

export const VOICE_LIMITS = {
  startTimeoutMs: 10_000, heartbeatMs: 20_000, leaseRenewMs: 10_000,
  answerMs: 120_000, maxPcmBytes: 20 * 1024 * 1024,
  maxOutboundBytes: 8 * 1024 * 1024, maxAudioBytes: 5 * 1024 * 1024,
  minSampleRate: 8_000, maxSampleRate: 192_000,
} as const;

type VoiceState = "CONNECTING" | "STARTING" | "THINKING" | "AI_SPEAKING" | "LISTENING" | "USER_SPEAKING" | "COMPLETING" | "DISCONNECTED";
type Message = { sequence: number; role: "USER" | "ASSISTANT"; kind: "OPENING" | "QUESTION" | "DEPTH_NUDGE" | "ANSWER" | "CLOSING"; content: string; turnId: string | null; objectiveId: string | null; audioPlayedAt: Date | null };
type Session = { id: string; epoch: number; status: InterviewAttemptStatus | string; startedAt: Date; finishBy: Date; assignmentSnapshot: unknown; submissionSnapshot: unknown; questionPlan: unknown; pendingAssistantSequence: number | null };
type AppendInput = { attemptId: string; epoch: number; socketId: string; role: Message["role"]; kind: Message["kind"]; content: string; turnId?: string; objectiveId?: string | null; completing?: boolean };
export type AssignmentSocketServices = {
  activate(input: { attemptId: string; ticket: string; socketId: string }): Promise<Session>;
  messages(attemptId: string): Promise<Message[]>;
  append(input: AppendInput): Promise<Message>;
  saveProgress(input: { attemptId: string; epoch: number; socketId: string; progress: InterviewProgress }): Promise<boolean>;
  acknowledge(input: { attemptId: string; epoch: number; socketId: string; sequence: number }): Promise<boolean>;
  renew(input: { attemptId: string; epoch: number; socketId: string }): Promise<boolean>;
  release(input: { attemptId: string; epoch: number; socketId: string }): Promise<void>;
  abandon(input: { attemptId: string; epoch: number; socketId: string }): Promise<boolean>;
  complete(attemptId: string, epoch: number, closingSequence: number): Promise<{ completed: boolean }>;
  question(input: { assignmentSnapshot: unknown; submissionSnapshot: unknown; questionPlan: unknown; messages: InterviewHistoryMessage[]; elapsedMinutes: number; signal: AbortSignal }): Promise<{ decision: { action: "ASK" | "DEPTH_NUDGE" | "CLOSE"; spokenText: string; objectiveId: string | null }; progress: InterviewProgress }>;
  transcribe(wav: Buffer, signal: AbortSignal): Promise<string>;
  speak(text: string, signal: AbortSignal): Promise<Buffer>;
};

function buffer(data: RawData): Buffer { return Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data as ArrayBuffer); }
function errorCode(error: unknown): string { return error && typeof error === "object" && "code" in error && typeof error.code === "string" ? error.code : "INTERVIEW_ERROR"; }
function publicError(error: unknown): string { return error instanceof Error && errorCode(error) !== "INTERVIEW_ERROR" ? error.message : "The interview connection failed. Please reconnect."; }
function logStage(stage: string, started: number) {
  if (process.env.INTERVIEW_TIMING_LOGS === "true") console.info(JSON.stringify({ event: "interview_stage", stage, durationMs: Math.round(performance.now() - started) }));
}

/** All DB mutations are guarded by socket epoch and socket ID. */
export function createDefaultAssignmentSocketServices(): AssignmentSocketServices {
  return {
    async activate(input) {
      const { prisma } = await import("../lib/prisma.js");
      const { activateAssignmentAttempt } = await import("../services/attemptActivation.service.js");
      const { createHash } = await import("node:crypto");
      const tokenHash = createHash("sha256").update(input.ticket).digest("hex");
      const ticket = await prisma.interviewSocketTicket.findFirst({ where: { attemptId: input.attemptId, tokenHash, consumedAt: null, expiresAt: { gt: new Date() } }, select: { userId: true } });
      if (!ticket) throw Object.assign(new Error("Session ticket expired. Request a new one."), { code: "TICKET_INVALID" });
      const activated = await activateAssignmentAttempt({ ...input, studentId: ticket.userId });
      const row = await prisma.assignmentInterviewAttempt.findUniqueOrThrow({ where: { id: activated.id }, select: { startedAt: true, finishBy: true } });
      if (!row.startedAt || !row.finishBy) throw new Error("Activated attempt has no session clock.");
      return { ...activated, startedAt: row.startedAt, finishBy: row.finishBy };
    },
    async messages(attemptId) {
      const { prisma } = await import("../lib/prisma.js");
      return prisma.assignmentInterviewMessage.findMany({ where: { attemptId }, orderBy: { sequence: "asc" }, select: { sequence: true, role: true, kind: true, content: true, turnId: true, objectiveId: true, audioPlayedAt: true } });
    },
    async append(input) {
      const { prisma } = await import("../lib/prisma.js");
      return prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT "id" FROM "AssignmentInterviewAttempt" WHERE "id" = ${input.attemptId} FOR UPDATE`;
        const attempt = await tx.assignmentInterviewAttempt.findUnique({ where: { id: input.attemptId }, select: { status: true, socketEpoch: true, activeSocketId: true, nextMessageSequence: true, finishBy: true } });
        const finalizationDeadline = attempt?.finishBy ? attempt.finishBy.getTime() + 120_000 : 0;
        if (!attempt || attempt.socketEpoch !== input.epoch || attempt.activeSocketId !== input.socketId || attempt.status !== "IN_PROGRESS" || (attempt.finishBy && Date.now() > finalizationDeadline && !input.completing)) throw Object.assign(new Error("Interview session changed."), { code: "SESSION_CHANGED" });
        const message = await tx.assignmentInterviewMessage.create({ data: { attemptId: input.attemptId, sequence: attempt.nextMessageSequence, role: input.role, kind: input.kind, content: input.content, turnId: input.turnId, objectiveId: input.objectiveId } });
        await tx.assignmentInterviewAttempt.update({ where: { id: input.attemptId }, data: { nextMessageSequence: { increment: 1 }, lastActivityAt: new Date(), ...(input.role === "ASSISTANT" ? { pendingAssistantSequence: message.sequence, currentQuestionSequence: message.sequence, sessionPhase: input.completing ? "CLOSING" : "QUESTION" } : { pendingTurnId: null, sessionPhase: "ANSWERED" }), ...(input.completing ? { status: "COMPLETING" } : {}) } });
        return message;
      });
    },
    async saveProgress(input) {
      const { prisma } = await import("../lib/prisma.js");
      const row = await prisma.assignmentInterviewAttempt.updateMany({ where: { id: input.attemptId, socketEpoch: input.epoch, activeSocketId: input.socketId, status: "IN_PROGRESS" }, data: { progress: input.progress as never } });
      return row.count === 1;
    },
    async acknowledge(input) {
      const { prisma } = await import("../lib/prisma.js");
      return prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT "id" FROM "AssignmentInterviewAttempt" WHERE "id" = ${input.attemptId} FOR UPDATE`;
        const attempt = await tx.assignmentInterviewAttempt.findUnique({ where: { id: input.attemptId }, select: { status: true, socketEpoch: true, activeSocketId: true, pendingAssistantSequence: true, lastPlaybackAckSequence: true } });
        if (!attempt || attempt.socketEpoch !== input.epoch || attempt.activeSocketId !== input.socketId || !["IN_PROGRESS", "COMPLETING"].includes(attempt.status)) return false;
        if (attempt.lastPlaybackAckSequence === input.sequence) return true;
        if (attempt.pendingAssistantSequence !== input.sequence) return false;
        const updated = await tx.assignmentInterviewMessage.updateMany({ where: { attemptId: input.attemptId, sequence: input.sequence, role: "ASSISTANT", audioPlayedAt: null }, data: { audioPlayedAt: new Date() } });
        if (updated.count !== 1) return false;
        await tx.assignmentInterviewAttempt.update({ where: { id: input.attemptId }, data: { lastPlaybackAckSequence: input.sequence, pendingAssistantSequence: null, sessionPhase: attempt.status === "COMPLETING" ? "FINALIZING" : "LISTENING", lastActivityAt: new Date() } });
        return true;
      });
    },
    async renew(input) {
      const { prisma } = await import("../lib/prisma.js");
      const now = new Date();
      const attempt = await prisma.assignmentInterviewAttempt.findUnique({ where: { id: input.attemptId }, select: { finishBy: true } });
      const resumeUntil = new Date(Math.min(now.getTime() + 120_000, (attempt?.finishBy?.getTime() ?? now.getTime()) + 120_000));
      const row = await prisma.assignmentInterviewAttempt.updateMany({ where: { id: input.attemptId, socketEpoch: input.epoch, activeSocketId: input.socketId, status: { in: ["IN_PROGRESS", "COMPLETING"] } }, data: { socketLeaseExpiresAt: new Date(now.getTime() + 30_000), resumeUntil, lastActivityAt: now } });
      return row.count === 1;
    },
    async release(input) {
      const { prisma } = await import("../lib/prisma.js");
      const attempt = await prisma.assignmentInterviewAttempt.findUnique({ where: { id: input.attemptId }, select: { finishBy: true } });
      const now = Date.now();
      await prisma.assignmentInterviewAttempt.updateMany({ where: { id: input.attemptId, socketEpoch: input.epoch, activeSocketId: input.socketId, status: { in: ["IN_PROGRESS", "COMPLETING"] } }, data: { activeSocketId: null, socketLeaseExpiresAt: null, resumeUntil: new Date(Math.min(now + 120_000, (attempt?.finishBy?.getTime() ?? now) + 120_000)) } });
    },
    async abandon(input) {
      const { prisma } = await import("../lib/prisma.js");
      const row = await prisma.assignmentInterviewAttempt.updateMany({ where: { id: input.attemptId, socketEpoch: input.epoch, activeSocketId: input.socketId, status: "IN_PROGRESS" }, data: { status: "ABANDONED", endedAt: new Date(), activeSocketId: null, socketLeaseExpiresAt: null, socketEpoch: { increment: 1 } } });
      return row.count === 1;
    },
    async complete(attemptId, epoch, closingSequence) {
      const { completeAssignmentAttempt } = await import("../services/evaluationOutbox.service.js");
      return completeAssignmentAttempt(attemptId, epoch, closingSequence);
    },
    async question(input) {
      const { generateAssignmentDecision } = await import("../services/assignmentInterviewer.service.js");
      return generateAssignmentDecision(input);
    },
    async transcribe(wav, signal) { const { transcribeAudio } = await import("../services/stt.service.js"); return transcribeAudio(wav, signal); },
    async speak(text, signal) { const { textToSpeech } = await import("../services/tts.service.js"); return textToSpeech(text, signal); },
  };
}

export function createAssignmentSocketHandler(services: AssignmentSocketServices) {
  return (socket: WebSocket) => {
    let state: VoiceState = "CONNECTING";
    let session: Session | null = null;
    let rate = 0;
    let chunks: Buffer[] = [];
    let bytes = 0;
    let currentTurn = "";
    let answerEnding = false;
    let answerTimer: ReturnType<typeof setTimeout> | undefined;
    let finishTimer: ReturnType<typeof setTimeout> | undefined;
    let pendingAudio: { sequence: number; audioId: string; kind: Message["kind"] } | null = null;
    const socketId = randomUUID();
    const abort = new AbortController();
    let queue: Promise<void> = Promise.resolve();
    let alive = true;
    let pongReceived = true;
    const send = (event: unknown) => {
      if (!alive || socket.readyState !== WebSocket.OPEN) return false;
      if (socket.bufferedAmount > VOICE_LIMITS.maxOutboundBytes) { socket.close(1013, "Connection too slow"); return false; }
      socket.send(JSON.stringify(event)); return true;
    };
    const setState = (next: VoiceState) => { state = next; send({ type: "state", state: next }); };
    const stop = () => { alive = false; abort.abort(); if (answerTimer) clearTimeout(answerTimer); if (finishTimer) clearTimeout(finishTimer); chunks = []; bytes = 0; };
    const fail = (error: unknown) => {
      if (!alive) return;
      send({ type: "error", code: errorCode(error), message: publicError(error), retryable: ["SESSION_ALREADY_ACTIVE", "SESSION_CHANGED", "TICKET_INVALID"].includes(errorCode(error)) });
      socket.close(1011, "Interview unavailable");
    };
    const claim = () => {
      if (!session || !alive) throw Object.assign(new Error("Interview session changed."), { code: "SESSION_CHANGED" });
      return { attemptId: session.id, epoch: session.epoch, socketId };
    };
    const speak = async (message: Message) => {
      // Show the saved question while speech synthesis runs. Audio playback is
      // still gated by its metadata, binary payload, and client acknowledgement.
      if (!send({ type: "assistant.text", sequence: message.sequence, text: message.content })) return;
      const synthesisStarted = performance.now();
      const audio = await services.speak(message.content, abort.signal);
      logStage("speech_synthesis", synthesisStarted);
      if (!alive || !session) return;
      if (!audio.length || audio.length > VOICE_LIMITS.maxAudioBytes) throw new Error("Voice output unavailable.");
      const audioId = randomUUID();
      pendingAudio = { sequence: message.sequence, audioId, kind: message.kind };
      setState("AI_SPEAKING");
      if (!send({ type: "assistant.audio.meta", sequence: message.sequence, audioId, mimeType: "audio/mpeg", byteLength: audio.length })) return;
      if (socket.bufferedAmount + audio.length > VOICE_LIMITS.maxOutboundBytes) throw new Error("Network is too slow for audio playback.");
      socket.send(audio, { binary: true });
    };
    const ask = async () => {
      const active = claim();
      setState("THINKING");
      const prior = await services.messages(active.attemptId);
      const questionStarted = performance.now();
      const result = await services.question({ assignmentSnapshot: session!.assignmentSnapshot, submissionSnapshot: session!.submissionSnapshot, questionPlan: session!.questionPlan, messages: prior, elapsedMinutes: (Date.now() - session!.startedAt.getTime()) / 60_000, signal: abort.signal });
      logStage("question_generation", questionStarted);
      if (!alive) return;
      if (!await services.saveProgress({ ...active, progress: result.progress })) throw Object.assign(new Error("Interview session changed."), { code: "SESSION_CHANGED" });
      if (result.decision.action === "CLOSE") { await closeInterview(); return; }
      if (!result.decision.spokenText.trim()) throw new Error("Question text is empty.");
      const kind = prior.length === 0 ? "OPENING" : result.decision.action === "DEPTH_NUDGE" ? "DEPTH_NUDGE" : "QUESTION";
      const message = await services.append({ ...active, role: "ASSISTANT", kind, content: result.decision.spokenText.trim().slice(0, 500), objectiveId: result.decision.objectiveId });
      await speak(message);
    };
    const closingText = "Thank you. Your interview is complete. Your teacher will review your responses.";
    const closeInterview = async () => {
      const active = claim();
      setState("COMPLETING");
      const message = await services.append({ ...active, role: "ASSISTANT", kind: "CLOSING", content: closingText, completing: true });
      await speak(message);
    };
    const enforceFinishBy = () => {
      if (!alive || !session) return;
      if (state === "LISTENING") queue = queue.then(closeInterview).catch(fail);
      else if (state === "USER_SPEAKING" && !answerEnding) { answerEnding = true; queue = queue.then(finishTurn).catch(fail); }
      else if (state === "AI_SPEAKING" || state === "THINKING") {
        send({ type: "error", code: "TIME_LIMIT", message: "The interview time is up. Finishing the current step.", retryable: true });
      }
    };
    const finishTurn = async () => {
      if (state !== "USER_SPEAKING") return;
      if (answerTimer) clearTimeout(answerTimer);
      const turnId = currentTurn;
      const pcm = Buffer.concat(chunks, bytes);
      chunks = []; bytes = 0; currentTurn = ""; answerEnding = false;
      setState("THINKING");
      if (!pcm.length) { if (Date.now() >= session!.finishBy.getTime()) await closeInterview(); else { send({ type: "error", code: "EMPTY_AUDIO", message: "We did not hear an answer. Please try again.", retryable: true }); setState("LISTENING"); } return; }
      const transcriptionStarted = performance.now();
      const text = (await services.transcribe(pcm16ToWav(pcm, rate), abort.signal)).trim();
      logStage("transcription", transcriptionStarted);
      if (!alive) return;
      if (Date.now() > session!.finishBy.getTime() + 120_000) { await closeInterview(); return; }
      if (!text) { if (Date.now() >= session!.finishBy.getTime()) await closeInterview(); else { send({ type: "error", code: "EMPTY_TRANSCRIPT", message: "We could not hear clear speech. Please try again.", retryable: true }); setState("LISTENING"); } return; }
      const active = claim();
      const message = await services.append({ ...active, role: "USER", kind: "ANSWER", content: text.slice(0, 10_000), turnId });
      send({ type: "user.transcript", turnId, sequence: message.sequence, text: message.content });
      if (Date.now() >= session!.finishBy.getTime()) await closeInterview();
      else await ask();
    };
    const startTimer = setTimeout(() => { if (state === "CONNECTING") { send({ type: "error", code: "START_TIMEOUT", message: "Start timed out. Please reconnect.", retryable: true }); socket.close(1008); } }, VOICE_LIMITS.startTimeoutMs);
    const leaseTimer = setInterval(() => { if (session && alive) void services.renew(claim()).then(owned => { if (!owned) fail(Object.assign(new Error("Interview moved to another tab."), { code: "SESSION_CHANGED" })); }).catch(fail); }, VOICE_LIMITS.leaseRenewMs);
    const heartbeat = setInterval(() => { if (!alive) return; if (!pongReceived) { socket.terminate(); return; } pongReceived = false; socket.ping(); }, VOICE_LIMITS.heartbeatMs);
    socket.on("pong", () => { pongReceived = true; });
    socket.on("message", (data, isBinary) => {
      if (!alive) return;
      if (isBinary) {
        if (state !== "USER_SPEAKING" || answerEnding) return;
        const frame = buffer(data);
        if (frame.length % 2 !== 0) { fail(Object.assign(new Error("Invalid PCM16 frame."), { code: "BAD_AUDIO" })); return; }
        if (bytes + frame.length > VOICE_LIMITS.maxPcmBytes) { answerEnding = true; send({ type: "error", code: "AUDIO_LIMIT", message: "The answer reached its audio limit. Processing it now.", retryable: true }); queue = queue.then(finishTurn).catch(fail); return; }
        bytes += frame.length; chunks.push(frame); return;
      }
      let event: unknown;
      try { event = JSON.parse(data.toString()); } catch { fail(Object.assign(new Error("Invalid interview event."), { code: "BAD_EVENT" })); return; }
      if (!event || typeof event !== "object" || !("type" in event)) { fail(Object.assign(new Error("Invalid interview event."), { code: "BAD_EVENT" })); return; }
      const item = event as Record<string, unknown>;
      if (item.type === "interview.start") {
        if (state !== "CONNECTING") return;
        state = "STARTING"; clearTimeout(startTimer);
        queue = queue.then(async () => {
          if (item.protocolVersion !== 1 || typeof item.attemptId !== "string" || !item.attemptId || typeof item.ticket !== "string" || !item.ticket || !Number.isInteger(item.sampleRate) || Number(item.sampleRate) < VOICE_LIMITS.minSampleRate || Number(item.sampleRate) > VOICE_LIMITS.maxSampleRate || "accessToken" in item || "cvText" in item) throw Object.assign(new Error("Invalid interview start."), { code: "BAD_START" });
          rate = Number(item.sampleRate);
          session = await services.activate({ attemptId: item.attemptId, ticket: item.ticket, socketId });
          if (!alive) { await services.release({ attemptId: session.id, epoch: session.epoch, socketId }); return; }
          finishTimer = setTimeout(enforceFinishBy, Math.max(0, session.finishBy.getTime() - Date.now()));
          send({ type: "interview.ready", attemptId: session.id, serverNow: new Date().toISOString(), startedAt: session.startedAt.toISOString(), finishBy: session.finishBy.toISOString() });
          const prior = await services.messages(session.id);
          const pending = session.pendingAssistantSequence ? prior.find(message => message.sequence === session!.pendingAssistantSequence && message.role === "ASSISTANT" && !message.audioPlayedAt) : null;
          if (pending) await speak(pending);
          else if (prior.some(message => message.kind === "CLOSING")) { setState("COMPLETING"); send({ type: "error", code: "FINALIZING", message: "Completion is being finalized. Refresh your attempt status.", retryable: true }); }
          else if (prior.length && prior.at(-1)?.role === "ASSISTANT" && prior.at(-1)?.audioPlayedAt) setState("LISTENING");
          else await ask();
        }).catch(fail);
        return;
      }
      queue = queue.then(async () => {
        if (!session) throw Object.assign(new Error("Start the interview first."), { code: "NOT_STARTED" });
        if (item.type === "speech.start") {
          if (state !== "LISTENING") return;
          if (Date.now() >= session.finishBy.getTime()) { await closeInterview(); return; }
          if (typeof item.turnId !== "string" || !/^[a-f0-9-]{36}$/i.test(item.turnId)) throw Object.assign(new Error("Invalid turn ID."), { code: "BAD_TURN" });
          currentTurn = item.turnId; chunks = []; bytes = 0; answerEnding = false; setState("USER_SPEAKING");
          answerTimer = setTimeout(() => { if (answerEnding || state !== "USER_SPEAKING") return; answerEnding = true; send({ type: "error", code: "ANSWER_LIMIT", message: "The answer reached two minutes. Processing it now.", retryable: true }); queue = queue.then(finishTurn).catch(fail); }, VOICE_LIMITS.answerMs);
        } else if (item.type === "speech.end") {
          if (item.turnId === currentTurn) await finishTurn();
        } else if (item.type === "assistant.audio.played") {
          if (state !== "AI_SPEAKING" || !pendingAudio || item.sequence !== pendingAudio.sequence || item.audioId !== pendingAudio.audioId) return;
          const acknowledged = await services.acknowledge({ ...claim(), sequence: pendingAudio.sequence });
          if (!acknowledged) throw Object.assign(new Error("Interview session changed."), { code: "SESSION_CHANGED" });
          const closing = pendingAudio.kind === "CLOSING";
          const sequence = pendingAudio.sequence;
          pendingAudio = null;
          if (closing) {
            const result = await services.complete(session.id, session.epoch, sequence);
            if (!result.completed) throw Object.assign(new Error("Completion could not be saved."), { code: "COMPLETION_PENDING" });
            send({ type: "interview.complete", attemptId: session.id }); socket.close(1000, "Interview complete");
          } else if (Date.now() >= session.finishBy.getTime()) await closeInterview();
          else setState("LISTENING");
        } else if (item.type === "interview.end" && item.reason === "USER_EXIT") {
          const ended = await services.abandon(claim());
          if (ended) send({ type: "interview.ended", status: "ABANDONED" });
          socket.close(1000, "Interview ended");
        } else throw Object.assign(new Error("Invalid interview event."), { code: "BAD_EVENT" });
      }).catch(fail);
    });
    socket.on("close", () => {
      clearTimeout(startTimer); clearInterval(leaseTimer); clearInterval(heartbeat);
      if (session) void services.release({ attemptId: session.id, epoch: session.epoch, socketId }).catch(() => undefined);
      stop();
    });
    socket.on("error", () => { socket.close(1011); });
  };
}
