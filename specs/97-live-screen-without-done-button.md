# Spec 97 — Live screen without the Done button

**Status:** Done
**Depends on:** 95
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/liveHandsFree.test.ts`, `specs/inventory/97-live-screen-without-done-button.md`
**Reuses:** `client/src/pages/student/LiveInterview.tsx`, `client/src/hooks/useVivaVoice.ts`, `client/src/lib/vivaSessionReducer.ts`, `client/src/lib/liveViewModel.ts`, `design/v3/live.html`, `DESIGN-SYSTEM.md#component-conventions`

## Goal

The live screen feels like a call: the student talks, sees they are being heard, and never has to say they are finished.

## Scope

- Remove the "Done answering" button and its client code. Keep "Repeat question" and "I need a moment".
- Keep the microphone on from "your turn" until the examiner's first sound, so late words are heard. It stays off while
  the examiner speaks.
- Words under "Your turn": "Just talk. I can tell when you've finished." before speech, and "Listening…" while speaking.
  While waiting for the reply: "Thinking about your answer".
- "I need a moment" shows that extra time was given.
- The setup screen says once: "No buttons to press. Pause when you've finished, and the examiner will carry on."
- Replace "2 to 10 minutes" with "5 to 12 minutes" on New assignment, My interviews and Topics, and move the fallback
  one-minute cue to match the 12-minute limit.
- In the error message, replace "check your slot" with deadline-neutral wording. This covers the live-copy item that the
  round-4 report reserved as number 78.
- Layout otherwise follows the approved `design/v3/live.html`; the two remaining buttons use the existing secondary style.
- This spec may edit the four client files in **Reuses**, `client/src/pages/teacher/NewAssignment.tsx`,
  `client/src/pages/student/MyInterview.tsx`, the Topics length text, their unit tests, and in `client/e2e/` only the checks
  and fixtures that press or expect the removed button.

## Explicit non-scope

- Server turn detection → spec 95.
- New browser flows for hands-free interviews → spec 99.
- A new visual design → spec 83 (decided: keep the approved look).

## Reuse first

- Keep all logic in the reducer and view model so it can be unit-tested. Use only existing tokens and components.

## Steps

1. Update the reducer and microphone rule, test first.
2. Remove the button and update the wording.
3. Update the affected browser checks so they prove the same behaviour without the button; list each in the Log.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/liveHandsFree.test.ts` passes: the microphone is on while listening and thinking, off from the examiner's first sound, and the two controls keep their rules. [unit]
- [x] No "Done answering", "2 to 10" or "check your slot" text remains in `client/src`. [static]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-14** — Removed the Done button. The browser sends audio all the time from the student's turn until the examiner's first sound. Eight visual baselines were replaced after checking that only the button, the new sentence and the "5 to 12 minutes" text changed.
- Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.
