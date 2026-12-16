# Spec 91 — Conversational examiner prompt and wording checks

**Status:** Done
**Depends on:** 85
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/live/examinerPrompt.ts`, `server/tests/vivaExaminerPrompt.test.ts`, `specs/inventory/91-conversational-examiner-prompt.md`
**Reuses:** `server/src/viva/live/judgePrompt.ts`, `server/src/viva/contracts/coverage.ts`, `docs/research/conversational-interview-research.md`

## Goal

Make each examiner reply sound like someone who listened: it picks up the student's own words and asks one precise
question about the weakest point.

## Scope

- A new prompt builder that asks for three parts in order: the decision line, the spoken line, and the point updates
  (spec 83 §10).
- What the model sees: the whole conversation on the current topic (up to 7 exchanges, 300 characters each), the latest
  answer (up to 1,200 characters), each point's status and note, the target point chosen by the server, a one-line
  summary of earlier topics, and time left.
- What the spoken line may do: an optional short neutral clause that mirrors the student ("You said the plan lists the
  features,") and then exactly one question. At most 2 sentences and 40 words.
- By answer type: **half answer**, name the part they gave and ask for the missing reason or step without naming it;
  **wrong claim**, give a concrete case where it breaks and ask what happens; **memorised**, ask for an example or a
  consequence; **vague**, ask what they mean by their own word; **strong**, ask one harder "what if".
- Wording checks return what is wrong with each part, so the caller can drop only that part. Keep the current bans on
  praise, correction, teaching and questions without a clear subject. Remove the fixed acknowledgement list and the
  fixed question openings.
- A hint check: reject a question that contains a distinctive word from the target point that neither the student nor an
  earlier question has used.

## Explicit non-scope

- Streaming, time limits and what to do on rejection → spec 94.
- Checking quality with a real model → spec 98.
- Deleting the old prompt builder → spec 98.

## Reuse first

- Import the praise, teaching, language and unclear-subject checks from `judgePrompt.ts` instead of copying them. Spec 86
  also relies on them, so their results for prepared questions must not change.

## Steps

1. Write one test conversation for each answer type.
2. Build the prompt and the checks.
3. Confirm the input stays within a fixed size for the longest allowed conversation.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaExaminerPrompt.test.ts` passes: natural two-part replies are accepted; praise, correction, teaching, hints and two questions are rejected with the failing part named. [unit]
- [x] A test proves the longest allowed conversation stays within the size limit and keeps the newest exchange whole. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-14** — The opening clause and the question are checked separately. The hint check lives in `live/hints.ts` and needs at least two new shared word stems, and half of the point's new wording; it may still be strict. Prompt version 2 (spec 98) tells the model not to be the first to name a technique, cause or effect.
- Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.
