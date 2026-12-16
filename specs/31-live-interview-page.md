# Spec 31 — Student live interview page

**Status:** Done
**Depends on:** Spec 13, Spec 24
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/pages/student/LiveInterview.tsx`, `client/src/components/viva/ExaminerOrb.tsx`, `client/src/components/viva/SetupCheck.tsx`, `client/src/lib/liveViewModel.ts`, `client/tests/liveViewModel.test.ts`, `specs/inventory/31-live-interview-page.md`
**Reuses:** `design/v3/live.html`, `design/v3/states.html`, `DESIGN-SYSTEM.md#states-and-motion`, `client/src/hooks/useVivaVoice.ts`, `client/src/components/viva/ui/`, `INVENTORY.md#audio-devices`

## Goal

The student talks with the examiner in a calm, focused screen: they always know who is speaking, when it is their
turn, what was asked, and that their words were heard, with no score, timer pressure or right/wrong signal.

## Scope

- `SetupCheck.tsx` first: mic permission + level meter (existing device helpers), "Play a test sound", headphones
  advice; "Start interview" `lg` button once the mic works. Mic blocked → red notice with browser-specific steps and
  "Try again".
- Live screen from `design/v3/live.html`: top bar (assignment, "Topic 3 of 5" from the hook, "Leave" ghost button with
  an inline confirm: "Leave now? What you said so far is sent to your teacher."); `ExaminerOrb` (speaking: bars +
  `blue` ring; thinking: breathe; listening: still) with a status line ("Examiner is speaking", "Your turn", "One
  moment"); the current question 28px (fades up 280 ms on change); the answer box showing the live caption, with the
  `blue` border + `blue-tint` ring on "Your turn" (220 ms) and the mic level; "Done answering" button (enabled per
  `canAnswerDone`).
- Overlays as inline states, not modals: reconnecting (spinner + "Reconnecting… your interview is saved"), ended
  ("Interview finished. Your teacher will receive the results." + "Back to my interviews"), time up (same with "Time is
  up"), error with retry.
- Accessibility: `aria-live="polite"` region announcing state changes and each new question; all controls ≥ 44px;
  reduced motion stops orb animation.
- `liveViewModel.ts`: status line text per state, orb mode per state, topic progress label, ended text per reason.

## Explicit non-scope

- Socket, audio and mic logic → spec 24 (consumed only). Routes → spec 32.

## Reuse first

- `useVivaVoice` for all session behaviour; `audioDevices.ts` for the setup check; spec 13 Button/Notice.

## Steps

1. Model + tests. 2. SetupCheck. 3. ExaminerOrb. 4. Page composing them.

## Done when

- [x] `node --experimental-strip-types --test tests/liveViewModel.test.ts` passes: each session state maps to its
      status line and orb mode; "Topic 3 of 5" from index 2/count 5; each end reason maps to its text; no output string
      contains "correct", "wrong", "score" or "marks". [unit]
- [x] `npm test` (client) passes with 0 failures; count in the Log. [unit]
- [x] No raw hex or palette class in the page, orb or setup check (grep in the Log). [static]
- [x] `specs/inventory/31-live-interview-page.md` lists page, components and model. [static]
- [x] `npx tsc -b` and `npm run lint` pass with 0 errors and no new warnings. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Built the student audio check and live interview screen, including the examiner orb, streamed
  question and caption, answer controls, inline leave confirmation, and reconnect, retry, and completion states.
  The setup check previews the browser's default input and output, matching the live hook. It can use the shared
  device helper for a missing microphone label and releases preview resources before starting the hook. Retry
  returns to setup with a fresh hook instance so the next Start gesture can activate audio immediately.
  - The title comes from the existing student interviews query, with “Viva interview” while the title is unavailable.
    Topic progress displays the hook's most recent join or resume snapshot because the protocol only sends topic
    progress in `ready`. The question fades in on a new ID, and the polite region announces the finalized question
    once its text has arrived. The page uses an interruption message for `failed` because the hook can also use
    that reason when it cannot confirm completion after reconnecting.
  - All 5 focused tests and all 88 client unit tests passed, with zero failures or skips. `npx tsc -b` and
    `npm run build` passed. `npm run lint` passed with zero errors and the same 27 warnings reported before this spec.
    The following scan returned zero matches (exit 1).

    ```sh
    rg -n --pcre2 '#[[:xdigit:]]{3,8}\b|(?:bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|divide|shadow|accent|caret)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3}\b|(?:bg|text|border|ring|fill|stroke|from|via|to)-(?:black|white)\b' client/src/pages/student/LiveInterview.tsx client/src/components/viva/{ExaminerOrb,SetupCheck}.tsx
    ```

  - There were zero tagged checks to defer. Route registration belongs to spec 32 and browser end-to-end coverage
    belongs to spec 33. Microphone and speaker behavior was not exercised with real devices in this run. GitHub
    issue and PR steps were skipped because the repository has no remote.
