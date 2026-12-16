# Spec 51 — Judge prompt v3: self-contained, intent-aware, mirrored language

**Status:** Done
**Depends on:** 46
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `specs/inventory/51-judge-prompt-v3.md`
**Reuses:** `docs/research/live-interview-diagnosis.md`, `server/src/viva/contracts/liveTurn.ts`, `server/src/viva/live/speculativeJudge.ts`, `server/src/viva/live/judgePrompt.ts`, `server/src/viva/live/judgeStream.ts`, `server/tests/vivaJudgeStream.test.ts`

## Goal

Make every generated examiner line sound like a person who listened: it knows the question just asked, reacts
to the intent, never leaves a dangling “aisa”, and speaks the student's language.

## Scope

- Payload adds `currentQuestion` (exact text the student heard), `intent` hint from the matcher, output language,
  `speechScript`, examiner gender, and the student's first name (used sparingly, never every turn).
- Header adds `intent` (spec 46) and `ack` — a 1–4 word neutral acknowledgement fitting what was said
  (e.g. “Achha.”, “Theek hai, samajh gaya.”, “Okay.”), never praise or correction.
- Question rules: one sentence, ≤ 25 words, self-contained (concept named explicitly), simpler vocabulary than
  textbook, concrete example welcome, no hints. For `rephrase`: same question, simpler words. For topic change:
  a short natural transition clause (“Chaliye, ab {topic} ki taraf chalte hain.”) generated only when the policy
  says `next_topic`.
- Validator additions: reject questions with an unresolved pronoun referent at sentence start; reject language
  mismatch against the requested output language; keep spec 41 neutrality checks.
- Bump prompt id to `viva-judge-v3`; keep latency budget (≤ 120 output tokens, existing timeouts).
- This spec may edit these existing files and their unit tests: `server/src/viva/live/judgePrompt.ts`, `server/src/viva/live/judgeStream.ts`, `server/tests/vivaJudgeStream.test.ts`.

## Explicit non-scope

- Choosing the action → spec 50. Playing audio → spec 53. Prepared phrases → spec 52.

## Steps

1. Read the cited diagnosis and spec 45 decisions; confirm current behaviour in the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass.
3. Run the whole unit suite, typecheck and build; record results and deferrals in the Log.

## Done when

- [x] Prompt builder tests assert current question, intent, language, script and name are present and budgeted. [unit]
- [x] Parser accepts `ack` and `intent`, caps lengths, and rejects dangling-referent and wrong-language lines. [unit]
- [x] Existing judge and speculative tests still pass. [unit]
- [x] Server typecheck, `npm test` and build pass. [static]

## Log

- **2026-12-12** — Implemented `viva-judge-v3` in the existing prompt builder and streamed judge. The payload
  carries the current question, matcher intent hint, requested language and script, examiner gender, first name,
  and an optional next-topic name supplied by policy. The question is sent verbatim within its serialized budget.
  Oversized questions retain both ends, and the older context and answer budgets were tightened to keep the
  expanded prompt within the 6,000-character test budget. The latest answer still retains both ends when
  shortened. The 120-token output cap and existing deadlines still apply.
  - The scope permits editing the judge stream and lists `liveTurn.ts` for reuse. The stream extends its strict
    Zod header locally with a validated optional `ack` and exposes `JudgeHeader` to judge subscribers. This
    preserves older headers and the spec 46 `answer` default. The acknowledgement check recognizes a bounded set
    of neutral forms in each supported language and script.
  - Questions have a 25-word limit. Both streaming channels check supported openers for dangling referents and
    check the language and script when the caller supplies them. A bare probe such as `Kyun` is accepted only on
    the legacy path for spec 11 compatibility. The wording checks are lexical. Naming the concept, retaining the
    meaning of a rephrase, and avoiding implicit hints also depend on the prompt.
  - A transition requires a `next_topic` header and policy-provided `nextTopic` with `next_topic` allowed. The
    validated clause reaches `onDone` after completion. New context fields remain optional for the existing session
    caller. Spec 53 owns supplying this context in production and playing the acknowledgements, rephrases, and
    transitions.
  - Passed **38 focused tests** (26 judge stream and 12 speculative) and all **453 server unit tests**, with zero
    failures or skips. Server typecheck and build passed. The server has no lint script. There were no tagged checks
    to defer. Real-model scenarios belong to spec 56. GitHub issue and PR steps were skipped because the repo has no
    remote.

