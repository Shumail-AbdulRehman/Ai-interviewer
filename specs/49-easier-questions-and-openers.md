# Spec 49 — Natural openers and prepared easier questions

**Status:** Done
**Depends on:** 46, 47
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `specs/inventory/49-easier-questions-and-openers.md`
**Reuses:** `ARCHITECTURE.md#topic-guide`, `server/src/viva/audio/preparedAudio.ts`, `docs/research/live-interview-diagnosis.md`, `server/src/viva/guide/guidePrompt.ts`, `server/src/viva/guide/generateTopicGuide.ts`, `server/src/viva/contracts/topicGuide.ts`, `server/src/viva/jobs/prepareAssignment.ts`, `server/tests/vivaTopicGuide.test.ts`, `server/tests/vivaPrepareAssignment.test.ts`

## Goal

Give every topic a warm, self-contained opener and a ready-made easier question, both pre-recorded, so the
examiner can respond to “I don't know” instantly and sensibly.

## Scope

- Topic guide gains per topic: `easierQuestion` (one concrete, everyday, self-contained question on the same core
  idea, no hint of the answer) and `openerEnglish` / `easierQuestionEnglish` variants for English-speaking
  students. Keep old guides valid (fields optional when reading frozen snapshots).
- Rewrite opener rules in the guide prompt: natural spoken phrasing a Pakistani teacher would use, one idea,
  ≤ 20 words, names the concept explicitly (never “yeh/aisa” without referent), honours `VIVA_SPEECH_SCRIPT`.
- Preparation synthesises and caches the new clips alongside openers (spec 47 cache key).
- This spec may edit these existing files and their unit tests: `server/src/viva/guide/guidePrompt.ts`, `server/src/viva/guide/generateTopicGuide.ts`, `server/src/viva/contracts/topicGuide.ts`, `server/src/viva/jobs/prepareAssignment.ts`, `server/src/viva/audio/preparedAudio.ts` (question clip selection for preparation and loading), `server/tests/vivaTopicGuide.test.ts`, `server/tests/vivaPrepareAssignment.test.ts`.

## Explicit non-scope

- When the easier question is used → spec 50. Live follow-up wording → spec 51.

## Steps

1. Read the cited diagnosis and spec 45 decisions; confirm current behaviour in the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass.
3. Run the whole unit suite, typecheck and build; record results and deferrals in the Log.

## Done when

- [x] Guide validation requires the new fields for new guides, accepts old snapshots without them. [unit]
- [x] Prompt text contains the self-contained rule, length limit and script switch; tests assert both scripts. [unit]
- [x] Preparation caches easier-question clips in both languages and skips them when unchanged. [unit]
- [x] Server typecheck, `npm test` and build pass. [static]
- [ ] A real one-page PDF produces openers and easier questions that a reviewer judges self-contained. [requires: OpenAI API key]

## Log

- **2026-12-12** — Added the required generated-guide question variants, backward-compatible snapshot parsing, and the v3 guide prompt. The prompt asks for one explicitly named concept per question and a concrete easier question. Generation and repair reuse the existing neutrality check and validate the 20-word limit, question marks, and script. Self-containment and difficulty still need the specified human review. The generator defaults to the validated `VIVA_SPEECH_SCRIPT` setting and accepts an injected script in unit tests. Previously checkpointed guides remain readable and continue from their saved preparation step.
- **2026-12-12** — Blocked on prepared audio. The Scope requires both language variants to be cached but excludes `server/src/viva/audio/preparedAudio.ts` from the editable-file list. The job already passes the full guide to the store and a new retry test verifies that handoff. The store enumerates only `openingQuestion`. The cache TODO runs against the real store with fake storage, database and TTS and observed 5 synthesized clips where the 5-topic guide calls for 20. Add `preparedAudio.ts` to scope so generation and loading can share the variant keys and reuse the spec 47 cache identity.
- **2026-12-12** — The focused run passed 29 tests with one cache TODO. The full server unit run passed 424 tests with the same TODO and zero failures. Server typecheck, strict typecheck of the focused tests, and server build passed. This spec touched only the server package. GitHub issue and PR steps were skipped because the repository has no remote.
- **2026-12-12** — Deferred: needs OpenAI API key and human review of questions generated from a real one-page PDF.
- **2026-12-12** — Completed the retry. The clip requirement conflicted with the original editable-file list. Added `preparedAudio.ts` to Scope for clip selection because the preparation job already passes the complete guide and the store shares clip selection between writing and loading. New variants use the existing voice profile and text hash. Legacy guides still prepare and load their original openers. Both English variants use the same configured TTS profile as the default-language variants. Live pronunciation was unverified.
- **2026-12-12** — Enabled and strengthened the cache test. It failed with 5 clips before the fix and now verifies 20 clip keys and texts through the preparation job, zero additional synthesis on retry, and loading with the stored hashes. All 42 focused tests and all 425 server unit tests passed with zero TODOs. Server typecheck, strict typecheck of the three focused test files, and server build passed. Only the server package was touched. GitHub steps were skipped because the repository has no remote. Deferred: needs OpenAI API key and human review of questions generated from a real one-page PDF.
