# Spec 86 — Prepared follow-up for every understanding point

**Status:** Done
**Depends on:** 83
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/tests/vivaPointFollowUps.test.ts`, `specs/inventory/86-prepared-point-follow-ups.md`
**Reuses:** `server/src/viva/contracts/topicGuide.ts`, `server/src/viva/guide/guidePrompt.ts`, `server/src/viva/guide/generateTopicGuide.ts`, `server/src/viva/audio/preparedAudio.ts`, `server/src/viva/audio/phrases.ts`

## Goal

Give every understanding point a ready-recorded follow-up question, so the examiner can keep digging even when the live
model is slow or fails.

## Scope

- The guide gains, per understanding point, one spoken follow-up in the interview language and one in English: at most
  20 words, names the concept, asks for a reason or an application, and does not reveal the point.
- New guides must have them; guides saved earlier stay valid without them. A point whose follow-up still fails its
  checks after the existing repair step keeps its place and simply has no prepared follow-up.
- Preparation records audio for each follow-up, with a stable clip name per point and language.
- Two new phrase families with 3 variants each, in the existing languages and genders: a **holding line** for a slow
  reply ("Okay, let me think about that for a second.") and a **gentle prompt** for a long silence ("Take your time.
  Start whenever you're ready."). Neither says anything about correctness.
- Assignments prepared before this change lack these clips. Nothing may fail because a clip is missing.
- This spec may edit the five files in **Reuses** and their unit tests.

## Explicit non-scope

- Choosing when to play a prepared follow-up → spec 96.
- Re-preparing old assignments → spec 99 (it records how).

## Reuse first

- Use the existing prepared-question rule, wording checks, repair step and clip hashing.

## Steps

1. Extend the guide contract and prompt; raise the prompt version.
2. Check and repair the new questions with the existing helpers.
3. Add the clips and phrases.
4. Cover old guides, failed repairs and missing clips in tests.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaPointFollowUps.test.ts` passes: every point in a new guide has both questions, an old guide still parses, a question that repeats the point's answer wording is rejected, and clips are recorded once. [unit]
- [x] Phrase tests pass for both new families in every language and gender. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-14** — Added one recorded follow-up per point in both languages. Deviations: a second phrase family, `revisit`, was added beside `holding`, and the guide is repaired only when more than 25% of the follow-ups fail, because one missing follow-up has a fallback.
- Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.
