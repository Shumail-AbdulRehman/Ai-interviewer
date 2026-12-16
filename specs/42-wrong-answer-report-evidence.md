# Spec 42 — Report each verified wrong answer

**Status:** Done
**Depends on:** 33
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `specs/inventory/42-wrong-answer-report-evidence.md`
**Reuses:** `server/src/viva/results/studentReport.ts`, `server/src/viva/contracts/dto.ts`, `server/tests/vivaStudentReport.test.ts`, `client/src/lib/vivaTypes.ts`, `client/src/pages/teacher/StudentReport.tsx`, `client/src/components/viva/ProbeTrail.tsx`, `client/tests/studentReportModel.test.ts`

## Goal

Show the reason and correct idea for each verified wrong answer, including when a later answer repairs the error.
The current report selects the first wrong statement's explanation and omits probe details for understood topics.

## Scope

- Project verified statements and explanations in transcript order, associate them with the original answer and
  exposing probe, and surface them alongside each topic verdict.
- This spec may edit the referenced report DTO, projection, page and probe trail, their unit tests, the report model
  and the HTTP report contract in `specs/ARCHITECTURE.md`. Reuse the existing quote verification and highlight offsets.

## Explicit non-scope

- Scoring stays with spec 03, teacher overrides with spec 18, and marking with spec 12. Keep student result visibility.

## Steps

1. Project all verified wrong statements and retain the server-derived topic verdict.
2. Render distinct explanations for each answer and distinguish a later correction when recorded.
3. Extend report fixtures and tests for multiple errors in one topic and an understood topic with a corrected error.

## Done when

- [x] Report tests cover multiple explanations, corrected mistakes, and omission of unverified quotes. [unit]
- [x] Client tests cover showing each explanation with its associated highlight and exposing probe. [unit]
- [x] Both unit suites, typechecks and builds pass. Client lint passes. [static]

## Log

- **2026-12-11** — The teacher report now shows each verified wrong statement with its original answer highlight,
  reason, correct idea, and recorded exposing question. Evidence follows transcript and quote order. Understood
  topics show the trail when they have verified mistakes or corrections. The report uses the existing verdict
  calculation and quote matcher.
- **Projection decisions.** Version 4 marking records correction on the understanding point. The trail labels the
  later answer that contains verified correction evidence, since the stored record has no per-wrong-belief
  correction link. An answer without a paired question can still carry evidence. An absent or out-of-topic
  exposing reference is omitted. The older topic summary fields and client fallback preserve compatibility with
  earlier report payloads, including the existing browser fixtures.
- **Verification.** All 6 focused server tests, 9 focused client tests, 308 server unit tests, and 99 client unit
  tests passed with zero failures or skips. Both typechecks and builds passed. Client lint passed with zero errors
  and 17 existing warnings outside the touched files.
- **Deferrals.** No requirements-tagged checks. The repository has no Git remote, so GitHub issue and PR steps
  were skipped.
