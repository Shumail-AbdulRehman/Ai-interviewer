import type { ResponseCreateParamsStreaming, ResponseStreamEvent } from "openai/resources/responses/responses";
import { readPointUpdates, type PointUpdate, type ReplyFailure } from "../contracts/coverage.js";
import { examinerDecisionSchema, type ExaminerDecision } from "../contracts/liveTurn.js";
import {
  buildExaminerPrompt, checkSpokenLine, MAX_SPOKEN_CHARS, mirrorProblem, pointAliases, type ExaminerInput,
} from "./examinerPrompt.js";
import { startsLikeBefore } from "./oneQuestion.js";
import { replayEvent, type Subscribe } from "./replayEvent.js";

const MAX_DECISION_CHARS = 1_024;
const MAX_UPDATES_CHARS = 4_000;
const MAX_OUTPUT_TOKENS = 320;

export type ExaminerTiming = { startedAt: number; firstTokenAt?: number; decisionAt?: number; lineAt?: number; updatesAt?: number };

/** How the spoken part ended. `line` is everything released to speech, which can be a clause without its question. */
export type ExaminerReply = { line?: string; problem?: ReplyFailure };

export type RunDecision = ExaminerDecision & {
  targetPointId?: string;
  /** Whether a spoken line follows. */
  speaks: boolean;
};

export type ExaminerRun = {
  readonly timing: Readonly<ExaminerTiming>;
  /** The answer is final, so the time limits start now. */
  markCommitted(): void;
  cancel(): void;
  onDecision: Subscribe<RunDecision>;
  /** Text that passed its checks, in order. */
  onSpeech: Subscribe<string>;
  /** Once per run. After a timeout, provider or decision failure there is no decision event. */
  onReply: Subscribe<ExaminerReply>;
  /** Once per run, after the reply. Null when the updates are missing or unreadable. */
  onUpdates: Subscribe<PointUpdate[] | null>;
  /** The decision is taking longer than it should. The run keeps going. */
  onSlow: Subscribe<void>;
};

export type ExaminerTurn = (input: ExaminerInput) => ExaminerRun;

export type ExaminerTurnDeps = {
  ai: {
    responses: {
      create(
        params: ResponseCreateParamsStreaming,
        options: { signal: AbortSignal; maxRetries: number },
      ): PromiseLike<AsyncIterable<ResponseStreamEvent>>;
    };
  };
  model: string;
  slowMs: number;
  timeoutMs: number;
  now(): Date;
};

/** The model often adds these fillers although the prompt forbids them. Beside a student's claim they sound like a correction. */
const withoutFillers = (text: string) => text.replace(/(?<=\S) (?:actually|exactly)\b(?=[\s?.,!])/giu, "");

function parseJson(text: string): unknown {
  try { return JSON.parse(text); } catch { return undefined; }
}

export function createExaminerTurn({ ai, model, slowMs, timeoutMs, now }: ExaminerTurnDeps): ExaminerTurn {
  return function examinerTurn(input) {
    const controller = new AbortController();
    const timing: ExaminerTiming = { startedAt: now().getTime() };
    const decisions = replayEvent<RunDecision>();
    const speech = replayEvent<string>();
    const replies = replayEvent<ExaminerReply>();
    const updates = replayEvent<PointUpdate[] | null>();
    const slow = replayEvent<void>();
    const { toId } = pointAliases(input.topic);
    let buffer = "";
    let decision: ExaminerDecision | undefined;
    let speaks = false;
    let released = "";
    let replied = false;
    let finished = false;
    let committed = false;
    let slowTimer: ReturnType<typeof setTimeout> | undefined;
    let deadline: ReturnType<typeof setTimeout> | undefined;

    function finish(found: PointUpdate[] | null) {
      if (finished) return;
      finished = true;
      clearTimeout(slowTimer);
      clearTimeout(deadline);
      controller.abort();
      if (found) timing.updatesAt = now().getTime();
      updates.emit(found);
    }

    function reply(result: ExaminerReply) {
      if (replied) return;
      replied = true;
      clearTimeout(slowTimer);
      timing.lineAt = now().getTime();
      replies.emit(result);
    }

    function fail(code: ReplyFailure) {
      if (finished) return;
      // Once the question is out, a late problem only costs the point updates.
      reply({ problem: code, ...(released && { line: released }) });
      finish(null);
    }

    function release(text: string) {
      released = released ? `${released} ${text}` : text;
      speech.emit(text);
    }

    function readDecision(line: string) {
      const parsed = examinerDecisionSchema.safeParse(parseJson(line));
      if (!parsed.success) return fail("decision");
      decision = parsed.data;
      const targetPointId = toId.get(decision.target);
      const asks = decision.move !== "next_topic" && decision.move !== "close";
      speaks = decision.intent === "answer" && asks && input.mayFollowUp;
      timing.decisionAt = now().getTime();
      clearTimeout(slowTimer);
      decisions.emit({ ...decision, ...(targetPointId && { targetPointId }), speaks });
      if (!speaks) reply({});
    }

    /** Speak the opening clause while the question is still being written. */
    function readLead() {
      if (!speaks || released || replied) return;
      const lead = buffer.match(/^\s*([^?؟\r\n]*?[.!۔])[ \t]+\S/u)?.[1]?.replace(/^["“](?=[^"”]*$)/u, "");
      // An opening that was used just now waits for its question, which may not need it.
      if (lead && !startsLikeBefore(lead, input.recentLines) && !mirrorProblem(lead, input)) release(withoutFillers(lead.trim()));
    }

    function readLine(line: string) {
      if (!speaks || replied) return;
      // Sometimes the model puts the whole line in quotation marks, as a script would.
      const text = /^["“].*[?؟]["”]$/u.test(line) ? line.slice(1, -1) : line.replace(/^“(?=[^”]*$)/u, "").replace(/(?<=^[^“]*)”$/u, "");
      const { mirror, question, problem } = checkSpokenLine(withoutFillers(text), input);
      if (!released && mirror) release(mirror);
      if (!question) return reply({ problem: problem === "hint" ? "hint" : "question", ...(released && { line: released }) });
      release(question);
      reply({ line: released });
    }

    function readUpdates(text: string) {
      const value = parseJson(text);
      const known = new Set(toId.values());
      const items = Array.isArray(value) ? value.map(item => item && typeof item === "object" && "id" in item
        ? { ...item, id: toId.get(String(item.id)) ?? "unknown" } : item) : value;
      finish(readPointUpdates(items, known));
    }

    const isFence = (line: string) => /^```(?:json)?$/u.test(line);

    function read(final = false) {
      while (!finished) {
        const newline = buffer.indexOf("\n");
        const line = (newline < 0 ? buffer : buffer.slice(0, newline)).trim();
        if (!decision) {
          if (buffer.length > MAX_DECISION_CHARS && newline < 0) return fail("decision");
          if (newline < 0 && !final) return;
          buffer = newline < 0 ? "" : buffer.slice(newline + 1);
          if (line && !isFence(line)) readDecision(line);
          else if (final && newline < 0) return fail("decision");
          continue;
        }
        // The spoken line can be empty or left out, so recognise the updates by their bracket.
        if (!replied && !line.startsWith("[")) {
          readLead();
          if (newline < 0 && !final) {
            if (line.length > MAX_SPOKEN_CHARS * 2) { reply({ problem: "question", ...(released && { line: released }) }); buffer = ""; }
            return;
          }
          buffer = newline < 0 ? "" : buffer.slice(newline + 1);
          if (line && !isFence(line)) readLine(line);
          else if (final && newline < 0) reply({ problem: "question" });
          continue;
        }
        if (!replied) reply({ problem: "question", ...(released && { line: released }) });
        const start = buffer.indexOf("[");
        const end = buffer.lastIndexOf("]");
        if (start >= 0 && end > start && parseJson(buffer.slice(start, end + 1)) !== undefined) return readUpdates(buffer.slice(start, end + 1));
        if (final || buffer.length > MAX_UPDATES_CHARS) finish(null);
        return;
      }
    }

    async function consume() {
      try {
        const stream = await ai.responses.create({
          ...buildExaminerPrompt(input), model, reasoning: { effort: "none" }, max_output_tokens: MAX_OUTPUT_TOKENS, store: false, stream: true,
        }, { signal: controller.signal, maxRetries: 0 });
        for await (const event of stream) {
          if (finished) return;
          if (event.type === "response.output_text.delta" && event.delta) {
            timing.firstTokenAt ??= now().getTime();
            buffer += event.delta;
            read();
          } else if (event.type === "response.completed" || event.type === "response.incomplete") return read(true);
          else if (event.type === "error" || event.type === "response.failed" || event.type.startsWith("response.refusal")) return fail("provider");
        }
        fail("provider");
      } catch {
        fail("provider");
      }
    }
    void consume();

    return {
      timing,
      markCommitted() {
        if (committed || finished) return;
        committed = true;
        if (!decision) slowTimer = setTimeout(() => { if (!decision && !replied) slow.emit(); }, slowMs);
        deadline = setTimeout(() => fail("timeout"), timeoutMs);
      },
      cancel() {
        if (finished) return;
        replied = true;
        finished = true;
        clearTimeout(slowTimer);
        clearTimeout(deadline);
        controller.abort();
      },
      onDecision: decisions.subscribe,
      onSpeech: speech.subscribe,
      onReply: replies.subscribe,
      onUpdates: updates.subscribe,
      onSlow: slow.subscribe,
    };
  };
}
