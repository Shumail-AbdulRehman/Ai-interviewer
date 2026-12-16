# Spec 98 — Conversation quality test and live tuning

**Status:** Blocked
**Depends on:** 96
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/scripts/conversationEval.ts`, `server/tests/fixtures/conversationEval.json`, `server/tests/conversationEval.test.ts`, `docs/research/conversation-eval-results.md`, `specs/inventory/98-conversation-quality-and-live-tuning.md`
**Reuses:** `server/scripts/interviewScenarios.ts`, `server/scripts/liveProbe.ts`, `server/src/viva/live/examinerTurn.ts`, `server/src/viva/live/endpoint.ts`, `docs/research/live-probe-results.md`

## Goal

Prove with real AI calls and real recordings that the interview digs deeper, sounds natural and responds in time, then set
the final values.

## Scope

- Scripted students on one 3-topic guide: **strong**, **half answers**, **confidently wrong**, **memorised**, **vague**,
  **stuck**, **rambling** and **mixed Urdu and English**. Their replies are scripted per understanding point, so a
  precise question gets the matching reply.
- Checks per conversation: each half answer gets a follow-up aimed at the missing point; no hint, praise or correction; no
  repeated question; weak topics revisited; a stuck student moved on kindly; no topic skipped because of a failure.
- Live speech run: play the spec 84 recordings through the real transcription and end-of-answer code. Count answers cut
  off early, answers that ended late, and the time from last word to first examiner audio.
- Targets: 90% of checks pass; at most 1 in 20 answers cut off; median ≤ 1.5 s and 95th percentile ≤ 3 s.
- Limits: `--max-judge-calls` (default 120) and `--max-audio-minutes` (default 20).
- Write full transcripts and tables to `docs/research/conversation-eval-results.md`, and set the measured waits and model as
  defaults in `server/src/config/env.ts` and `server/.env.example`.
- Move the old scenario script to the new reply stream. Then delete `judgeStream.ts`, `judge.default.ts`, the old prompt
  builder and the one-answer transcription function once nothing imports them.
- This spec may edit or delete those files and their tests, and adjust prompt wording in `examinerPrompt.ts`.

## Explicit non-scope

- Changing rules of the policy or coverage → spec 99 (files a numbered follow-up).
- A human opinion on the voice → spec 99.

## Reuse first

- Reuse the call limit, report format and fake-stream approach of `interviewScenarios.ts`.

## Steps

1. Build the scripted students and checks with a fake model.
2. Add the live run and its limits.
3. Remove the replaced modules.
4. Leave the live run to the operator; afterwards record results and set the defaults.

## Done when

- [x] `cd server && node --import tsx --test tests/conversationEval.test.ts` passes: all eight students run offline, and a deliberately bad examiner fails each check. [unit]
- [x] No file in `server/` imports the removed judge modules. [static]
- [ ] `docs/research/conversation-eval-results.md` holds a real run that meets the three targets, or lists each miss with its transcript. [requires: OpenAI API key, ElevenLabs API key, sample recordings]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-14** — Built the eight scripted students, the checks and the live speech run, removed the replaced modules, and set `gpt-6-luna` as the live default. `conversationEval.ts` replaces `interviewScenarios.ts` instead of porting it, because the old script tested the removed judge format.
- Found and fixed while building it: the missing return visits (spec 90), repeated questions on a return visit (spec 93), and speech that was complete early being thrown away.
- Second real run: 45 of 50 checks passed (target 90%, met) and 0 of 10 answers were cut off (met). The reply time missed its target: median 2,955 ms against 1,500 and 95th percentile 3,728 ms against 3,000. In the first run the median was 2,180 ms; the model itself was slower in the second.
- Measured cause: Node closes an idle connection after 4 s, so most replies open a new one. A call on an open connection gave its first token after 564 ms; after 8 s of silence it took 1,663 ms. Also, the model sometimes puts its line in quotation marks and the check then rejects it. Both were fixed afterwards, see the next line.
- Third real run, after the fixes (connections to OpenAI stay open through `undici`, the voice connects together with the model call, quotation marks are removed): 47 of 50 checks passed, 0 of 10 cut off, median 2,399 ms and 95th percentile 3,005 ms. Better, but both still miss their targets (1,500 and 3,000). Three session tests now allow a voice connection that is opened in the pause and closed unused.
- Not changed: the waits. The provider rated one unfinished computer-voice sentence 0.96 finished, so shorter waits must be judged on recordings of people. Also not changed: OpenAI's priority tier, which costs more. In 15 paired calls it brought the first sentence from a median of 877 ms to 696 ms. One of the 30 calls ended with "Request blocked" after its first sentence; the cause is unknown.
- Open: the third box. The speech run used computer-generated voices, and the reply time misses its target.
- Checked on the finished code: all 625 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.
