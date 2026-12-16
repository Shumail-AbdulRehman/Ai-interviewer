# Spec 54 — Client turn-taking and control messages

**Status:** Done
**Depends on:** 46
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `specs/inventory/54-client-turn-taking.md`
**Reuses:** `ARCHITECTURE.md#live-turn-intents`, `ARCHITECTURE.md#live-socket-protocol`, `client/src/lib/mp3Playback.ts`, `client/src/hooks/useVivaVoice.ts`, `client/src/lib/vivaSessionReducer.ts`, `client/tests/vivaSessionReducer.test.ts`

## Goal

Stop the browser from missing short or quiet answers and let the student ask to hear the question again or for
time, without speaking over the examiner.

## Scope

- Lower the speech-onset gate so one-word answers (“haan”, “nahi”, “pata nahi”) are captured: tune the RMS
  threshold and consecutive-frame count, keep pre-roll; make them constants with comments and tests.
- Keep the mic open for ~700 ms after a commit (grace window, spec 53) and send that audio; stop on examiner
  audio start.
- Expose `requestRepeat()` and `requestTime()` that send `control.repeat` / `control.need_time` (spec 46), with
  debounce and disabled states while the examiner is speaking.
- Reducer tracks the server's active action/intent for captions (e.g. “Repeating the question”, “Take your time”).
- This spec may edit these existing files and their unit tests: `client/src/hooks/useVivaVoice.ts`, `client/src/lib/vivaSessionReducer.ts`, `client/tests/vivaSessionReducer.test.ts`.

## Explicit non-scope

- Buttons and layout → spec 55. Barge-in → spec 45 (decided: not now).

## Steps

1. Read the cited diagnosis and spec 45 decisions; confirm current behaviour in the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass.
3. Run the whole unit suite, typecheck and build; record results and deferrals in the Log.

## Done when

- [x] Reducer and hook-logic tests: short-answer capture thresholds, grace window open/close, control messages
      sent once per press and blocked while examiner speaks, action captions. [unit]
- [x] Client `npx tsc -b`, lint (0 errors), `npm test` and build pass. [static]

## Log

- **2026-12-12** — Lowered speech onset from RMS 0.008 to 0.006 and from three worklet frames to two (about
  40 ms). Kept the 15-frame pre-roll. After about 200 ms of quiet in an active capture, a fresh speech onset
  sends `speech.start` ahead of the PCM so a quiet continuation can reopen transcription even below the server's
  PCM speech threshold.
  - Spec 53 exposes a provisional commit as continued `listening` with a nonfinal caption. The client follows
    that phase through the server-owned grace window, which defaults to 700 ms and can be configured. Settled
    turns mute on `thinking`, and `audio.start` closes the mic gate even if the phase is still `listening`.
    The explicit Done answering path still commits immediately, as defined in spec 53.
  - The hook now exposes `requestRepeat()`, `requestTime()`, `canRequestRepeat`, and `canRequestTime`. Both
    requests share a 350 ms debounce and wait for the server response in the thinking phase after a successful
    send. The reducer exposes the validated `action` and its neutral `actionCaption` separately from the student
    transcript. An omitted or unrecognized action clears the action caption while retaining a valid phase.
    Spec 55 owns rendering these controls and captions.
  - All 22 focused tests and all 109 client unit tests passed with zero failures, skips, or TODOs. Client
    `npx tsc -b`, strict typechecking of the focused test file, `npm run lint`, and `npm run build` passed.
    An existing MP3 test now checks the empty onset list by length to avoid narrowing the list to `never[]`
    with the installed Node assertion types. Lint reported zero errors and 17 warnings outside the changed
    files. The build reported a bundle-size warning.
  - No tagged checks to defer. Capture was verified with synthetic PCM and protocol frames. Recorded speech and
    browser acceptance remain outside this spec's checks. GitHub issue and PR steps were skipped because the
    repository has no remote.

