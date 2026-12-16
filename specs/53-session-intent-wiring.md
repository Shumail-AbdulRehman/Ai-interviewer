# Spec 53 — Session wiring for intents, transitions and the grace window

**Status:** Done
**Depends on:** 49, 50, 51, 52
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `specs/inventory/53-session-intent-wiring.md`
**Reuses:** `server/src/viva/live/turnIntent.ts`, `server/src/viva/live/policy.ts`, `server/src/viva/live/judgePrompt.ts`, `server/src/viva/audio/phrases.ts`, `server/src/viva/audio/voiceOutput.ts`, `ARCHITECTURE.md#live-turn-intents`, `server/src/viva/live/session.ts`, `server/src/viva/live/session.default.ts`, `server/src/websocket/viva.socket.ts`, `server/src/viva/marking/markAttempt.ts`, `server/tests/vivaSession.test.ts`, `server/tests/vivaMarkAttempt.test.ts`

## Goal

Connect intents to what the student hears, so each scenario in spec 45 §2 plays out naturally end to end.

## Scope

- On commit: run the matcher; if it returns an intent, act without calling the judge (zero model latency).
  Otherwise use the judge header's intent and `ack`. Pass `currentQuestion`, language, name, script and gender
  to the judge.
- Implement each policy action with the phrase families and prepared clips: `easier`, `reassure_next`,
  `repeat`, `rephrase`, `grant_time` (extend silence window to 30 s once per question), `decline_and_reask`,
  `process_reply`, `ask_again`, plus spoken topic transitions and the one-minute notice.
- Handle `control.repeat` and `control.need_time` socket messages the same as the spoken intents.
- Grace window: after commit, if speech resumes within ~700 ms, cancel the queued acknowledgement and merge into
  the same answer (one re-judge). Make the window configurable.
- Persist non-answer turns with their intent so marking ignores them as evidence (marker already reads
  `answerVerdict`; mark them `null` / excluded).
- Greeting uses the student's first name from the profile when present.
- This spec may edit these existing files and their unit tests: `server/src/viva/live/session.ts`, `server/src/viva/live/session.default.ts`, `server/src/websocket/viva.socket.ts`, `server/src/viva/marking/markAttempt.ts`, `server/tests/vivaSession.test.ts`, `server/tests/vivaMarkAttempt.test.ts`.

- **English examiner default (user, 2026-12-12):** the examiner speaks **English** by default; students may answer in
  Urdu, English or both and are judged equally. Config `VIVA_EXAMINER_LANGUAGE` = `english` (default) | `urdu_mix`
  (the spec 45 §5 mirroring behaviour). In `english` mode every examiner line (phrases, openers, easier questions,
  generated follow-ups, transitions, closing) is plain, simple English; Urdu wording is used only in `urdu_mix`.
  Add `VIVA_EXAMINER_LANGUAGE` to `server/src/config/env.ts` and `server/.env.example` (this spec may edit both);
  pass the output language to the judge and phrase selection; use the guide's English opener/easier-question
  variants in `english` mode.

## Explicit non-scope

- Client buttons → spec 55. Scenario evaluation → spec 56.

## Steps

1. Read the cited diagnosis and spec 45 decisions; confirm current behaviour in the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass.
3. Run the whole unit suite, typecheck and build; record results and deferrals in the Log.

## Done when

- [x] Session tests with fakes cover every intent path, both control messages, grace-window merge and cancel,
      one-minute notice, language mirroring, and that matcher hits make no judge call. [unit]
- [x] Marking excludes non-answer turns (test via existing marking fixtures). [unit]
- [x] Server typecheck, `npm test` and build pass. [static]

## Log

- **2026-12-12** — Wired spoken intents and both socket controls to the live policy and voice queue. The session plays the prepared action clips, cached question audio, validated topic transitions, and the once-per-interview notice. Profile first names are prepared at startup for greeting and closing. English is the default examiner language. `urdu_mix` uses Urdu script and common Roman Urdu markers to mirror the student’s transcript. The provider model, voice ID, and language-code settings still come from the shared spec 47 TTS profile. Voice selection remains in spec 48.
  - `VIVA_TURN_GRACE_MS` defaults to 700 ms. Automatic commits keep the microphone open and hold examiner output until the window expires. A provisional judge may start after an unmatched commit. Resumed speech cancels it, opens fresh realtime transcription, and submits the merged answer at most once more. An explicit Done answering confirms the current turn immediately. A repeat or think-time control during the window takes precedence over the provisional answer. Starting the provisional judge after matching the commit avoids model calls on recognized requests even when an earlier partial transcript looked like an answer.
  - The zero-judge rule for matched clarification and the request to rephrase overlap. Matched clarification uses conservative local wording changes where available and replays the same question when a safe rewrite is unavailable. Judge-classified clarification uses its validated rewrite. The existing voice queue gets a session-local copy of the latest streamed question for verbatim replay.
  - English mode reuses an older opener when its existing recording is English. When the configured language has no usable prepared opener or same-topic easier clip, the session uses the technical failure path. A missing easier variant on a known question replays the current one. No fixed question is synthesized during a turn.
  - The current schema stores live verdicts in `liveVerdict`. Non-answer rows carry a null live verdict and explicit `timing.intent`. The marker filters them from both the prompt and quote verification. Rows with legacy null verdicts remain eligible.
  - All 51 focused tests and all 477 server unit tests passed with zero failures, skips, or TODOs. `npm run typecheck`, strict typechecking of both focused test files, and `npm run build` passed. Only the server package was touched. There were no tagged checks to defer. Live pronunciation and already-published audio refresh remain unverified as recorded in specs 48 and 52. GitHub issue and PR steps were skipped because the repository has no remote.

