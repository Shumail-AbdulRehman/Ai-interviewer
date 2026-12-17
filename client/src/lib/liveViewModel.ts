import { resultsMessage } from "./myInterviewModel.ts";
import { plural } from "./shellModel.ts";
import { actionCaptions } from "./vivaSessionReducer.ts";
import type { vivaSessionFlags, VivaEndReason, VivaPhase, VivaSessionState } from "./vivaSessionReducer.ts";

export type Speaker = "examiner" | "you" | "think";

const statuses = {
  connecting: "Connecting to your interview…",
  examiner: "Examiner is speaking",
  listening: "Your turn",
  thinking: "One moment",
  reconnecting: "Reconnecting. Your interview is saved.",
  closing: "Finishing your interview…",
  ended: "You’re done",
  error: "The interview could not continue",
} satisfies Record<VivaPhase, string>;

/** Who has the floor, and the words for a screen reader. */
export function livePresentation(phase: VivaPhase, isPlaying: boolean, showYourTurn: boolean): { status: string; turn: Speaker } {
  if (showYourTurn) return { status: statuses.listening, turn: "you" };
  const talking = phase === "examiner" || phase === "listening" || phase === "thinking" || phase === "closing";
  if (talking && isPlaying) return { status: statuses.examiner, turn: "examiner" };
  if (phase === "examiner" || phase === "listening") return { status: statuses.thinking, turn: "think" };
  return { status: statuses[phase], turn: "think" };
}

type LiveGuidanceInput = Pick<VivaSessionState, "phase" | "elapsedSec" | "closingNotice" | "caption" | "isPlaying"> & Partial<Pick<VivaSessionState, "resumed">> &
  Pick<ReturnType<typeof vivaSessionFlags>, "showYourTurn" | "canRequestRepeat" | "canRequestTime" | "actionCaption">;

const legacyClosingNotice = { startSec: 660, softCloseSec: 720 };

/** The words beside each name and what the two buttons can do. */
export function liveGuidance({
  phase, elapsedSec, closingNotice, caption, isPlaying, showYourTurn, canRequestRepeat, canRequestTime, actionCaption, resumed,
}: LiveGuidanceInput) {
  const inConversation = phase === "examiner" || phase === "listening" || phase === "thinking";
  const { status, turn } = livePresentation(phase, isPlaying, showYourTurn);
  const said = caption.trim().length > 0;
  const { startSec, softCloseSec } = closingNotice ?? legacyClosingNotice;
  const action = inConversation ? actionCaption : null;
  return {
    status,
    turn,
    inConversation,
    canRequestRepeat,
    canRequestTime,
    examinerDetail: turn !== "you" && phase === "examiner" && action === actionCaptions.rephrase ? "is asking it in easier words"
      : turn === "examiner" ? "is speaking" : turn === "you" ? null
      : phase === "closing" ? "is finishing the interview" : said ? "is thinking about your answer" : "is getting the next question",
    yourDetail: turn !== "you" ? null : action ?? (said ? "listening" : null),
    placeholder: turn === "you" ? "Just talk. I can tell when you’ve finished." : resumed && !said ? "You’re back. The interview goes on where you left off." : "Your words will appear here.",
    timeCue: inConversation && elapsedSec >= startSec && elapsedSec < softCloseSec ? "About one minute left" : null,
  };
}

export function topicProgressLabel(index: number, count: number) {
  return index >= 0 && index < count ? `Topic ${index + 1} of ${count}` : null;
}

/** What a student reads while the connection is lost. */
export function lostConnection({ returnBy, offline }: Pick<VivaSessionState, "returnBy" | "offline">, now: number) {
  if (returnBy === null || !offline) return null;
  const seconds = Math.max(0, Math.ceil((returnBy - now) / 1_000));
  const { returnsLeft } = offline;
  return {
    timeLeft: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`,
    returns: returnsLeft === 0 ? "You have no returns left. Only a very short break is possible now."
      : `You can still come back ${plural(returnsLeft, "time")}.`,
  };
}

/** The server stopped the interview because it could not hear the student. */
const listeningFaults: Record<string, string> = {
  LISTENING_OUT_OF_CREDITS: "The speech service has run out of credits, so the examiner can’t hear you.",
  LISTENING_UNAVAILABLE: "The speech service stopped working, so the examiner can’t hear you.",
};

export function listeningFault(code: string | undefined) {
  const cause = code === undefined ? undefined : listeningFaults[code];
  return cause && `${cause} This is not your fault, and your answers so far are saved. Tell your teacher, who can let you take it again.`;
}

/** The last screen. It never shows a mark. */
export function interviewEnding(reason: VivaEndReason | null, elapsedSec = 0, topicCount = 0, errorCode?: string) {
  const fault = reason === "failed" ? listeningFault(errorCode) : undefined;
  if (fault) return { title: "The interview had to stop", detail: fault, done: false };
  if (reason === "failed") return { title: "The interview was interrupted", detail: "Go back to your interviews to see if you can rejoin.", done: false };
  if (reason === "disconnected") {
    return {
      title: "Your connection was lost for too long",
      detail: "The interview has ended. What you said was sent to your teacher, who can give you a retake.", done: false,
    };
  }
  const minutes = Math.round(elapsedSec / 60);
  const talked = minutes > 0 && topicCount > 0 ? `You talked for ${plural(minutes, "minute")}. ` : "";
  return { title: reason === "time" ? "Time is up" : statuses.ended, detail: `${talked}${resultsMessage}.`, done: true };
}
