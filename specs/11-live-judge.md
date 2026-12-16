# Spec 11 — Live judge (streamed, speculative)

**Status:** Done
**Depends on:** Spec 03
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/live/judgePrompt.ts`, `server/src/viva/live/judgeStream.ts`, `server/src/viva/live/speculativeJudge.ts`, `server/src/viva/live/judge.default.ts`, `server/tests/vivaJudgeStream.test.ts`, `server/tests/vivaSpeculativeJudge.test.ts`, `specs/inventory/11-live-judge.md`
**Reuses:** `server/src/viva/contracts/liveTurn.ts`, `server/tests/vivaFixtures.ts`, `docs/research/answer-judging-latency.md`

## Goal

The only LLM call on the live path: one streamed call per student answer that returns the verdict and move first and
then the next question as text deltas, started early on stable partial transcripts and cancelled if the final answer
changes meaningfully.

## Scope

- `judgePrompt.ts` (versioned `JUDGE_PROMPT_VERSION`): builds instructions + input from: the topic's guide entry
  (points, reasoning checks, wrong beliefs, probe ideas), the last 2–3 exchanges on this topic, questions asked on the
  topic, seconds left, allowed moves (from spec 10 at call time, passed in), unclear core topics. Instructions: output
  line 1 = compact JSON header `{"verdict","move","gap"}`, then a newline, then **one** question sentence (≤ 30 words)
  in conversational Pakistani Urdu with English technical terms that refers to the student's own words; never say
  whether the answer was right, never explain or teach, never give the answer; for `test_claim` build a concrete case
  where the student's claim breaks; for `next_topic`/`close` output an empty question line. Input under ~1.5k tokens.
- `judgeStream.ts`: `createJudge(deps)` → `judge(input, {signal}) → JudgeRun` where `JudgeRun` emits `onHeader(header)`
  once (validated with the contract; invalid → `onError("BAD_HEADER")`), `onQuestionDelta(text)` for each chunk,
  `onQuestionChunkForSpeech(text)` when a speakable chunk is ready (at sentence punctuation, comma after ≥ 6 words, or
  ≥ 10 words), `onDone(fullQuestion)`, `onError(code)`. Uses OpenAI Responses streaming with model `VIVA_LIVE_MODEL`,
  reasoning off/minimal, max output ~120 tokens. Timeout: no valid header within `VIVA_JUDGE_TIMEOUT_MS` after
  `markCommitted()` is called → `onError("TIMEOUT")` and abort. Records `startedAt`, `firstTokenAt`, `headerAt`.
- `speculativeJudge.ts`: `createSpeculativeJudge(judge)` with `onPartial(text, turnProbability)`,
  `onFinal(text) → JudgeRun`, `cancel()`. Starts a run when probability ≥ threshold and the partial has been stable for
  250 ms; on final: reuse the running/finished run if the final text adds fewer than 3 words and no negation/correction
  words ("nahi", "not", "actually", "matlab", "I mean") compared with the speculated text, else cancel and start fresh.
  Reports `speculative: true|false` for timing.

## Explicit non-scope

- Choosing what happens next or fallbacks → spec 10. Sending text to TTS or the browser → specs 20, 22.
- Final marking → spec 12.

## Reuse first

- OpenAI singleton via `deps` (`server/src/lib/openai.ts` in the default wiring). Contracts from spec 03; do not
  redeclare enums. Look at the old `turnController.service.ts` only to see the existing Responses usage.

## Steps

1. Read the OpenAI Responses streaming event names in the installed SDK types (`node_modules/openai`) and record them.
2. Write prompt builder, stream parser (header line split across chunks must work), timeout and timing.
3. Write the speculative controller with an injected clock.
4. Tests with a fake streaming client.

## Done when

- [x] `node --import tsx --test tests/vivaJudgeStream.test.ts` passes: a header split across 3 chunks is parsed once;
      question deltas follow; speech chunks break at punctuation / 10 words; an invalid header raises `BAD_HEADER`; no
      header within the timeout after commit raises `TIMEOUT` and aborts the request; the prompt contains the allowed
      moves and the student's latest answer and stays under 6,000 characters for the fixture. [unit]
- [x] `node --import tsx --test tests/vivaSpeculativeJudge.test.ts` passes: no start below the probability threshold or
      before 250 ms of stability; a final that adds 2 neutral words reuses the run; a final adding "nahi, actually" or
      ≥ 3 words cancels and restarts; `cancel()` aborts. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [x] `specs/inventory/11-live-judge.md` lists the exports and event names. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Implemented the versioned live prompt, streamed Responses judge, speculative controller, and shared OpenAI
  wiring in `server/src/viva/live/`. The prompt budgets the guide and the last three same-topic exchanges and keeps both ends of
  long answers so late corrections reach the judge. The shared Zod contracts validate headers and bound the follow-up text as it
  streams. The prompt governs the question's phrasing and examiner behavior. Spec 10's policy remains responsible for move
  sanitization and fallback.
  - Verified against installed OpenAI SDK 7.20.0. The stream consumes `response.output_text.delta` and `response.completed`.
    The error paths handle `error`, `response.failed`, `response.incomplete`, `response.refusal.delta`, and
    `response.refusal.done`. Provider retries are disabled. The run reports start, first text token, and header times in
    epoch milliseconds.
  - Created one speculative controller per answer. It replays each event to subscribers that attach on commit, including
    when the speculation has already finished. The one-call rule allows the spec's explicit exception for a materially
    changed transcript. The obsolete request is cancelled before a single replacement starts. Reuse allows up to two neutral
    added words and requires the original words to remain in order. Deletions, substitutions, and new correction or negation
    markers trigger the same replacement.
  - The header gets the configured deadline from commit. Once both the header and commit are present, an unfinished
    question gets a fresh deadline of the same length so a stalled stream can fall back. Invalid question text and
    provider failures have distinct terminal codes.
  - Focused tests passed (12 stream, 12 speculation). All 209 server unit tests passed with zero failures and zero skips.
    Server typecheck and build passed. The server has no lint script. There were no tagged checks to defer. GitHub issue
    and PR steps were skipped because the repository has no remote.
