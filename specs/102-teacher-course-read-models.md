# Spec 102 — Course summaries for the teacher (server)

**Status:** Done
**Depends on:** 100
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/results/courseSummary.ts`, `server/src/viva/contracts/courseDto.ts`, `server/tests/vivaCourseSummary.test.ts`
**Reuses:** `server/src/viva/results/teacherHome.ts`, `server/src/viva/results/classView.ts`

## Goal

Two read-only endpoints give the course pages their numbers: every course of a teacher at once, and one course with each student's marks.

## Scope

- `GET /teacher/courses`: for each owned course: name, code, students, waiting join requests, assignments, attention, and interviews per day for the last 14 days in `VIVA_TIMEZONE`.
- `GET /teacher/courses/:classroomId`: students with user id, name, email and one mark per assignment; per assignment the quartiles; topic totals with the assignment they belong to.
- Reuse the existing row building and score rules, so a mark here always equals the mark on Results. No change to the database, and nothing is written.
- Owner check as in the existing teacher endpoints. Only active students are listed.
- This spec may edit: `server/src/routes/teacherResults.route.ts`, `server/src/controllers/teacherResults.controller.ts`.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- Client calls → spec 103.
- Showing marks to students → spec 100.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaCourseSummary.test.ts` passes: medians, quartiles, marks per student, daily counts and the owner check are right, and one teacher never sees another teacher's course. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs. Added `GET /teacher/courses` and `GET /teacher/courses/:classroomId`. The student card also gained `assignment.classroomId`, which the student pages need to group interviews by course.
- Checked on the finished code: all 637 server unit tests, server typecheck and build.
- No issue or PR: the repository has no remote.
