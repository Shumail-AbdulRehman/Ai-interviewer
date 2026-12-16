# Spec 111 — Student report and full transcript

**Status:** Done
**Depends on:** 104
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/src/components/viva/Transcript.tsx`, `client/src/lib/transcriptModel.ts`, `client/tests/transcriptModel.test.ts`
**Reuses:** `design/v3/report.html`, `client/src/lib/studentReportModel.ts`, `DESIGN-SYSTEM.md#component-conventions`

## Goal

The report has the approved look, and the whole interview has its own section as an easy-to-read chat.

## Scope

- Mark, jump list, class position, summary, topics with question and answer side by side, what was wrong, the right idea, change mark.
- Full transcript, asked for by the user on 2026-12-15: its own section on the page, always visible, not behind a button. A chat with both speakers apart, times, topic dividers, wrong words underlined, Urdu right to left, and a search. It has its own entry in the jump list, and a long interview scrolls inside the section.
- Keep retry marking, mark as checked, earlier interviews, previous and next student.
- This spec may edit: `client/src/pages/teacher/StudentReport.tsx`, `client/src/components/viva/ProbeTrail.tsx`.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- Printing or sharing a transcript → spec 100.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/transcriptModel.test.ts` passes: turns, topic dividers, highlights, search and empty interviews are right. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs. The full transcript is its own section that is always on the page, as the user asked, not a button. Mixed Urdu and English sentences were drawn in the wrong word order; fixed by marking Urdu with `lang="ur"` only.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
