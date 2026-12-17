export type VivaServerState = "examiner" | "listening" | "thinking" | "reconnecting" | "closing" | "ended";
export type VivaPhase = "connecting" | "error" | VivaServerState;
/** `disconnected` is decided in the browser: the student could not come back in time. */
export type VivaEndReason = "completed" | "left" | "time" | "failed" | "disconnected";
export type MicLevel = 0 | 1 | 2 | 3;
type VivaError = { code: string; message: string; retryable: boolean };
type ClosingNotice = { startSec: number; softCloseSec: number };
/** What the student has left if the connection drops now. */
export type OfflineAllowance = { returnWithinSec: number; returnsLeft: number };
export type VivaControl = "control.repeat" | "control.need_time";

export const actionCaptions = {
  easier: "Here is an easier one",
  reassure_next: "Moving to the next topic",
  repeat: "Repeating the question",
  rephrase: "Rephrasing the question",
  grant_time: "Extra time added. Take your time.",
  decline_and_reask: "Returning to the question",
  process_reply: "Returning to the question",
  ask_again: "Please say that again",
} as const;

type VivaExaminerAction = keyof typeof actionCaptions;

export type VivaServerFrame =
  | { type: "ready"; resumed: boolean; elapsedSec: number; topicIndex: number; topicCount: number; closingNotice?: ClosingNotice; offline?: OfflineAllowance; speechRate?: number }
  /** Also sent when the interview gets more time, with the new end. */
  | { type: "topic.progress"; topicIndex: number; closingNotice?: ClosingNotice }
  | { type: "state"; value: VivaServerState; action?: VivaExaminerAction }
  | { type: "question"; id: string; text: string; final: boolean }
  | { type: "caption"; text: string; final: boolean }
  | { type: "audio.start"; audioId: string; kind: "ack" | "prepared" | "stream" }
  | { type: "audio.end"; audioId: string }
  | { type: "pong" }
  | { type: "ended"; reason: VivaEndReason }
  | ({ type: "error" } & VivaError);

export type VivaSessionEvent = VivaServerFrame
  | { type: "socket.closed"; returnBy?: number }
  | { type: "mic.level"; level: MicLevel }
  | { type: "clock"; elapsedSec: number }
  | { type: "audio.pending"; value: boolean }
  | { type: "audio.playing"; value: boolean }
  | { type: "leave" };

export type VivaSessionState = {
  phase: VivaPhase;
  action: VivaExaminerAction | null;
  questionId: string | null;
  question: string;
  questionFinal: boolean;
  caption: string;
  captionFinal: boolean;
  topicIndex: number;
  topicCount: number;
  elapsedSec: number;
  closingNotice: ClosingNotice | null;
  /** The student just came back, and the same question is asked again. */
  resumed: boolean;
  offline: OfflineAllowance | null;
  /** While the connection is lost: the moment the student must be back by. */
  returnBy: number | null;
  micLevel: MicLevel;
  audioPending: boolean;
  isPlaying: boolean;
  endReason: VivaEndReason | null;
  error: VivaError | null;
};

export const initialVivaSession: VivaSessionState = {
  phase: "connecting", action: null, questionId: null, question: "", questionFinal: false,
  caption: "", captionFinal: false, topicIndex: 0, topicCount: 0, elapsedSec: 0,
  closingNotice: null,
  resumed: false, offline: null, returnBy: null, micLevel: 0, audioPending: false, isPlaying: false,
  endReason: null, error: null,
};

export function vivaSessionFlags(state: VivaSessionState) {
  const showYourTurn = state.phase === "listening" && !state.audioPending && !state.isPlaying;
  return {
    showYourTurn,
    /** Late words still belong to the answer, so the microphone stays on until the examiner is heard. */
    micOpen: showYourTurn || (state.phase === "thinking" && !state.audioPending && !state.isPlaying),
    canRequestRepeat: showYourTurn,
    canRequestTime: showYourTurn,
    actionCaption: state.action ? actionCaptions[state.action] : null,
  };
}

export function vivaSessionReducer(state: VivaSessionState, event: VivaSessionEvent): VivaSessionState {
  if (state.endReason || (state.phase === "ended" && event.type !== "ended")) return state;
  if (state.phase === "error" && event.type !== "ended") return state;

  switch (event.type) {
    case "ready":
      return {
        ...state, phase: "examiner", action: null, resumed: event.resumed, elapsedSec: event.elapsedSec,
        topicIndex: Math.max(0, event.topicIndex - 1), topicCount: event.topicCount,
        closingNotice: event.closingNotice ?? null, offline: event.offline ?? null, returnBy: null,
        questionId: null, question: "", questionFinal: false, caption: "", captionFinal: false, error: null,
      };
    case "topic.progress":
      if (event.topicIndex > state.topicCount) return state;
      return { ...state, topicIndex: event.topicIndex - 1, closingNotice: event.closingNotice ?? state.closingNotice };
    case "state": {
      const action = event.action ?? null;
      if (state.phase === event.value) return state.action === action ? state : { ...state, action };
      return { ...state, phase: event.value, action, micLevel: 0 };
    }
    case "question": {
      const sameQuestion = event.id === state.questionId;
      if (sameQuestion && state.questionFinal && !event.final) return state;
      // The server sends growing snapshots and can replace a draft with a fallback on the final frame.
      const question = !sameQuestion || event.final || event.text.startsWith(state.question)
        ? event.text : state.question + event.text;
      return {
        ...state, questionId: event.id, question, questionFinal: event.final,
        resumed: state.resumed && (sameQuestion || state.questionId === null),
        caption: sameQuestion ? state.caption : "", captionFinal: sameQuestion && state.captionFinal,
      };
    }
    case "caption":
      return { ...state, caption: event.text, captionFinal: event.final };
    case "socket.closed":
      return {
        ...state, phase: "reconnecting", action: null, micLevel: 0, audioPending: false, isPlaying: false,
        returnBy: event.returnBy ?? state.returnBy,
      };
    case "ended":
      return {
        ...state, phase: "ended", action: null, endReason: event.reason, micLevel: 0,
        // The last screen says why a failed interview stopped.
        audioPending: false, isPlaying: false, error: event.reason === "failed" ? state.error : null,
      };
    case "error":
      return {
        ...state, phase: event.retryable ? "reconnecting" : "error", action: null, micLevel: 0,
        audioPending: false, isPlaying: false,
        error: { code: event.code, message: event.message, retryable: event.retryable },
      };
    case "leave":
      return { ...state, phase: "closing", action: null, micLevel: 0, audioPending: false, isPlaying: false };
    case "mic.level":
      return vivaSessionFlags(state).micOpen && state.micLevel !== event.level
        ? { ...state, micLevel: event.level } : state;
    case "clock":
      return event.elapsedSec > state.elapsedSec ? { ...state, elapsedSec: event.elapsedSec } : state;
    case "audio.start":
      return state.audioPending ? state : { ...state, audioPending: true, micLevel: 0 };
    case "audio.pending":
      return state.audioPending === event.value ? state : { ...state, audioPending: event.value, micLevel: 0 };
    case "audio.playing":
      return state.isPlaying === event.value ? state : { ...state, isPlaying: event.value };
    default:
      return state;
  }
}

const CONTROL_DEBOUNCE_MS = 350;

export function createVivaControls(send: (frame: { type: VivaControl }) => boolean, now: () => number) {
  let nextPressAt = -Infinity;
  return (type: VivaControl, state: VivaSessionState) => {
    if (!vivaSessionFlags(state).showYourTurn) return false;
    const pressedAt = now();
    if (pressedAt < nextPressAt || !send({ type })) return false;
    nextPressAt = pressedAt + CONTROL_DEBOUNCE_MS;
    return true;
  };
}

/** Microphone level above which the meter moves. The server decides by itself what counts as speech. */
export const SPEECH_THRESHOLD = 0.006;

function nonnegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function readClosingNotice(value: unknown): ClosingNotice | undefined {
  if (!value || typeof value !== "object" || !("startSec" in value) || !("softCloseSec" in value)) return undefined;
  const { startSec, softCloseSec } = value;
  if (nonnegativeInteger(startSec) && nonnegativeInteger(softCloseSec) && startSec < softCloseSec) return { startSec, softCloseSec };
}

export function parseVivaFrame(json: string): VivaServerFrame | null {
  let value: unknown;
  try { value = JSON.parse(json); } catch { return null; }
  if (!value || typeof value !== "object") return null;
  const frame = value as Record<string, unknown>;

  switch (frame.type) {
    case "ready": {
      const { resumed, elapsedSec, topicIndex, topicCount, offline, speechRate } = frame;
      if (typeof resumed === "boolean" && nonnegativeInteger(elapsedSec)
        && nonnegativeInteger(topicIndex) && nonnegativeInteger(topicCount) && topicIndex <= topicCount) {
        const ready: Extract<VivaServerFrame, { type: "ready" }> = { type: "ready", resumed, elapsedSec, topicIndex, topicCount };
        const closingNotice = readClosingNotice(frame.closingNotice);
        if (closingNotice) ready.closingNotice = closingNotice;
        if (typeof speechRate === "number") ready.speechRate = speechRate;
        if (offline && typeof offline === "object" && "returnWithinSec" in offline && "returnsLeft" in offline) {
          const { returnWithinSec, returnsLeft } = offline;
          if (nonnegativeInteger(returnWithinSec) && nonnegativeInteger(returnsLeft)) ready.offline = { returnWithinSec, returnsLeft };
        }
        return ready;
      }
      break;
    }
    case "topic.progress": {
      const { topicIndex } = frame;
      if (nonnegativeInteger(topicIndex) && topicIndex > 0) {
        const closingNotice = readClosingNotice(frame.closingNotice);
        return { type: "topic.progress", topicIndex, ...(closingNotice && { closingNotice }) };
      }
      break;
    }
    case "state": {
      const { value, action } = frame;
      if (value === "examiner" || value === "listening" || value === "thinking" || value === "reconnecting"
        || value === "closing" || value === "ended") {
        return typeof action === "string" && Object.hasOwn(actionCaptions, action)
          ? { type: "state", value, action: action as VivaExaminerAction }
          : { type: "state", value };
      }
      break;
    }
    case "question":
      if (typeof frame.id === "string" && typeof frame.text === "string" && typeof frame.final === "boolean") {
        return { type: "question", id: frame.id, text: frame.text, final: frame.final };
      }
      break;
    case "caption":
      if (typeof frame.text === "string" && typeof frame.final === "boolean") {
        return { type: "caption", text: frame.text, final: frame.final };
      }
      break;
    case "audio.start": {
      const { audioId, kind } = frame;
      if (typeof audioId === "string" && (kind === "ack" || kind === "prepared" || kind === "stream")) {
        return { type: "audio.start", audioId, kind };
      }
      break;
    }
    case "audio.end":
      if (typeof frame.audioId === "string") return { type: "audio.end", audioId: frame.audioId };
      break;
    case "pong":
      return { type: "pong" };
    case "ended": {
      const { reason } = frame;
      if (reason === "completed" || reason === "left" || reason === "time" || reason === "failed") {
        return { type: "ended", reason };
      }
      break;
    }
    case "error": {
      const { code, message, retryable } = frame;
      if (typeof code === "string" && typeof message === "string" && typeof retryable === "boolean") {
        return { type: "error", code, message, retryable };
      }
      break;
    }
  }
  return null;
}
