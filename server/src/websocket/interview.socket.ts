import { WebSocket, WebSocketServer, type RawData } from "ws";
import { pcm16ToWav } from "../utils/wav.js";
import { transcribeAudio } from "../services/stt.service.js";
import { generateQuestion, type ConversationMessage } from "../services/interviewer.service.js";
import { textToSpeech } from "../services/tts.service.js";

type State = "CONNECTING" | "LISTENING" | "USER_SPEAKING" | "THINKING" | "AI_SPEAKING";
const defaultServices = { transcribeAudio, generateQuestion, textToSpeech };

function toBuffer(data: RawData): Buffer {
  return Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data as ArrayBuffer);
}

function wordCount(value: string) {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

export function registerInterviewSocket(wss: WebSocketServer, services = defaultServices) {
  // Test fixtures inject fake services and do not need Supabase/Postgres. The real
  // server uses the default services and enables the authenticated persistence path.
  const persistenceEnabled = services === defaultServices;

  wss.on("connection", socket => {
    let state: State = "CONNECTING";
    let sampleRate = 48000;
    let cvText = "";
    let interviewId = "";
    let audioChunks: Buffer[] = [];
    let audioBytes = 0;
    let history: ConversationMessage[] = [];
    let startedAt = 0;
    let answerCount = 0;
    let detailedAnswerCount = 0;
    let totalAnswerWords = 0;
    let pendingCompletion = false;
    let finalized = false;
    const abort = new AbortController();
    const alive = () => !abort.signal.aborted && socket.readyState === WebSocket.OPEN;
    const send = (data: unknown) => { if (alive()) socket.send(JSON.stringify(data)); };
    const setState = (next: State) => {
      if (!alive()) return;
      state = next;
      send({ type: "state", state });
    };
    const remember = (message: ConversationMessage) => {
      history = [...history, message].slice(-12);
    };
    const persistMessage = async (message: ConversationMessage) => {
      remember(message);
      if (!persistenceEnabled || !interviewId) return;
      const { prisma } = await import("../lib/prisma.js");
      const { MessageRole } = await import("../generated/prisma/enums.js");
      await prisma.interviewMessage.create({
        data: {
          interviewId,
          role: message.role === "user" ? MessageRole.USER : MessageRole.ASSISTANT,
          content: message.content,
        },
      });
    };
    const finalize = async (status: "COMPLETED" | "FAILED") => {
      if (finalized || !persistenceEnabled || !interviewId) return;
      finalized = true;
      const { prisma } = await import("../lib/prisma.js");
      const { InterviewStatus } = await import("../generated/prisma/enums.js");
      await prisma.interview.updateMany({
        where: { id: interviewId },
        data: {
          status: status === "COMPLETED" ? InterviewStatus.COMPLETED : InterviewStatus.FAILED,
          completedAt: new Date(),
        },
      });
    };
    const fail = (error: unknown) => {
      if (!alive()) return;
      console.error("Interview pipeline error:", error instanceof Error ? error.name : "unknown");
      send({ type: "error", message: error instanceof Error ? error.message : "Interview pipeline failed. Please restart." });
      abort.abort();
      audioChunks = [];
      void finalize("FAILED").finally(() => socket.close(1011, "Interview pipeline failed"));
    };
    const askQuestion = async () => {
      const question = await services.generateQuestion({ history, cvText, signal: abort.signal });
      if (!alive()) return;
      await persistMessage({ role: "assistant", content: question });
      send({ type: "assistant.text", text: question });
      const audio = await services.textToSpeech(question, abort.signal);
      if (!alive()) return;
      if (!audio.length) throw new Error("TTS returned empty audio.");
      setState("AI_SPEAKING");
      send({ type: "assistant.audio.meta", mimeType: "audio/mpeg" });
      socket.send(audio, { binary: true }, error => { if (error) fail(error); });
    };
    const closeWithMessage = async () => {
      const closing = "Shukriya, aapka interview complete ho gaya. Aapne apne technical experience ko clearly explain kiya.";
      await persistMessage({ role: "assistant", content: closing });
      send({ type: "assistant.text", text: closing });
      const audio = await services.textToSpeech(closing, abort.signal);
      if (!alive()) return;
      if (!audio.length) throw new Error("TTS returned empty audio.");
      pendingCompletion = true;
      setState("AI_SPEAKING");
      send({ type: "assistant.audio.meta", mimeType: "audio/mpeg" });
      socket.send(audio, { binary: true }, error => { if (error) fail(error); });
    };

    socket.on("message", async (data, isBinary) => {
      if (!alive()) return;
      try {
        if (isBinary) {
          if (state !== "USER_SPEAKING") return;
          const chunk = toBuffer(data);
          if (chunk.length % 2 !== 0) throw new Error("Invalid PCM16 audio chunk.");
          audioBytes += chunk.length;
          if (audioBytes > 20 * 1024 * 1024) throw new Error("Answer is too long. Please restart with a shorter answer.");
          audioChunks.push(chunk);
          return;
        }

        const message = JSON.parse(data.toString());
        if (!message || typeof message !== "object") throw new Error("Invalid interview event.");
        switch (message.type) {
          case "interview.start": {
            if (state !== "CONNECTING") return;
            if (!Number.isInteger(message.sampleRate) || message.sampleRate < 8000 || message.sampleRate > 192000) {
              throw new Error("Invalid microphone sample rate.");
            }
            if (persistenceEnabled) {
              if (typeof message.interviewId !== "string" || !message.interviewId.trim()) {
                throw new Error("This interview has no database record. Upload your CV again.");
              }
              if (typeof message.accessToken !== "string" || !message.accessToken) {
                throw new Error("Please sign in before starting the interview.");
              }
              const { authenticateAccessToken } = await import("../middlewares/auth.middleware.js");
              const user = await authenticateAccessToken(message.accessToken);
              if (!user) throw new Error("Your session expired. Please sign in again.");
              const { prisma } = await import("../lib/prisma.js");
              const interview = await prisma.interview.findFirst({
                where: { id: message.interviewId, userId: user.id },
                include: { messages: { orderBy: { createdAt: "asc" } } },
              });
              if (!interview) throw new Error("Interview not found or it does not belong to this account.");
              interviewId = interview.id;
              cvText = interview.resumeText.trim();
              history = interview.messages.slice(-12).map(item => ({
                role: item.role === "USER" ? "user" : "assistant",
                content: item.content,
              }));
              await prisma.interview.update({
                where: { id: interview.id },
                data: { status: "IN_PROGRESS", startedAt: interview.startedAt ?? new Date() },
              });
            } else {
              if (typeof message.cvText !== "string" || !message.cvText.trim() || message.cvText.length > 30000) {
                throw new Error("Please upload your CV before starting the interview (maximum 30,000 characters).");
              }
              cvText = message.cvText.trim();
            }
            sampleRate = message.sampleRate;
            startedAt = Date.now();
            setState("THINKING");
            await askQuestion();
            break;
          }
          case "speech.start":
            if (state !== "LISTENING") return;
            audioChunks = [];
            audioBytes = 0;
            setState("USER_SPEAKING");
            break;
          case "speech.end": {
            if (state !== "USER_SPEAKING") return;
            setState("THINKING");
            const pcm = Buffer.concat(audioChunks);
            audioChunks = [];
            audioBytes = 0;
            if (!pcm.length) { setState("LISTENING"); return; }
            const transcript = await services.transcribeAudio(pcm16ToWav(pcm, sampleRate), abort.signal);
            if (!alive()) return;
            if (!transcript) { setState("LISTENING"); return; }
            await persistMessage({ role: "user", content: transcript });
            send({ type: "user.transcript", text: transcript });
            answerCount += 1;
            const words = wordCount(transcript);
            totalAnswerWords += words;
            if (words >= 35) detailedAnswerCount += 1;
            const elapsed = Date.now() - startedAt;
            const averageWords = totalAnswerWords / answerCount;
            const readyToFinish = elapsed >= 8 * 60 * 1000 &&
              (detailedAnswerCount >= 3 || (elapsed >= 10 * 60 * 1000 && averageWords >= 22));
            if (elapsed >= 15 * 60 * 1000 || readyToFinish) await closeWithMessage();
            else await askQuestion();
            break;
          }
          case "assistant.audio.played":
            if (state === "AI_SPEAKING") {
              if (pendingCompletion) {
                await finalize("COMPLETED");
                send({ type: "interview.complete" });
                abort.abort();
                socket.close(1000, "Interview completed");
              } else setState("LISTENING");
            }
            break;
          case "interview.end":
            abort.abort();
            audioChunks = [];
            await finalize("COMPLETED");
            socket.close(1000, "Interview ended");
            break;
        }
      } catch (error) { fail(error); }
    });
    socket.on("error", fail);
    socket.on("close", () => {
      abort.abort();
      audioChunks = [];
      history = [];
      cvText = "";
      if (!finalized && interviewId) void finalize("FAILED");
    });
  });
}
