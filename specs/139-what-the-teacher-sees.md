# Spec 139 — What the teacher sees

**Status:** Done
**Depends on:** 134, 135
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/connectionLostReport.test.ts`, `client/tests/connectionLostReport.test.tsx`
**Reuses:** `client/src/pages/teacher/StudentReport.tsx`, `client/src/components/viva/RetakePanel.tsx`, `client/src/lib/studentReportModel.ts`

## Goal

The teacher sees that the connection was lost and can give a retake without leaving the report.

## Scope

- Next to the date and length: how often the student was disconnected and for how long. Nothing when it never happened.
- The review notice explains the reason `connection_lost`: the interview stopped because the student's internet did not come back, and the mark covers only what was asked.
- That notice has a "Give retake" button next to "Mark is fine". It opens the existing retake panel for this student. The result is shown in the report.
- This spec may edit: `StudentReport.tsx`, `studentReportModel.ts`, `vivaTypes.ts` and their tests.

## Explicit non-scope

- A retake for several students → spec 110 built it on the class page.

## Reuse first

- `RetakePanel`, `RetakeFeedback` and `giveRetakes`. Do not write a second form.

## Steps

1. Add the fields to the client's types.
2. Show the line, the reason and the button.

## Done when

- [x] `cd client && npm test` covers a report with no, one and several disconnections, and the retake button only when the connection ended the interview. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude) — Built. Server suite 708 of 708, client suite 238 of 238.
