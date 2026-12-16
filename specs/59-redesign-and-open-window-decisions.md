# Spec 59 — Round-4 redesign and open-window interview decisions

**Status:** Done
**Depends on:** 58
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `specs/inventory/59-redesign-and-open-window-decisions.md`
**Reuses:** `design/v3/`, `design/README.md`, `docs/planning/intake.md`, `specs/DESIGN-SYSTEM.md`, `server/prisma/schema.prisma`

## Goal

Record the two decisions every later spec in 60–77 builds on: the new visual direction, and interviews that
students take any time before a deadline, with teacher-chosen retakes.

## Scope

### §1 Visual direction
Round 4, direction "Paper + Signal" on sage, approved by the user on 2026-12-12 ("Approve, start Codex").
`design/v3/` is the picture; `DESIGN-SYSTEM.md` is the closed token list. Round 3 (grey + blue, Hanken Grotesk)
is retired; its token names are removed by spec 65.

### §2 Open interview window (user, 2026-12-12: "teacher just tells the date till which student can give interview at any time")
- The teacher sets only a deadline (date and time). No start date, no daily hours, no per-student slots.
- The interview opens for every participant as soon as preparation finishes and the assignment is published.
- Each participant gets one `ORIGINAL` grant: opens at publish time (or when a late joiner is added), closes at
  the deadline, `slotStartsAt` null, one attempt.
- Assignments created before this change keep their slot grants; every read path accepts both shapes.

### §3 Retakes ("after that time teacher … can give option for retake to whom he/she pleases")
- The teacher selects any participants and gives a `RETAKE` grant: opens now, closes at a time the teacher picks
  (in the future, at most 60 days ahead), one attempt, optional note up to 500 characters (stored as the reason).
- Allowed before or after the deadline. Skipped for a student who is in an interview right now.
- If the student already has an unused, unexpired retake, its closing time is updated instead of adding another.
- Replaces "Give new slot" entirely.

### §4 Which interview counts
The latest attempt with a ready evaluation counts for the score, verdicts and every class statistic. Earlier
attempts stay visible in the student's report. A teacher's changed mark belongs to the attempt it was made on.

### §5 Student status in the class view
`not_taken` (window open, no attempt) · `in_interview` · `marking` · `marked` · `edited` · `marking_failed` ·
`missed_deadline` (window closed, nothing completed, no open retake) · `retake_open` (unused open retake; carries
its closing time). A row also carries when the counted interview was taken.

### §6 Teacher home attention
The "missed slot" item becomes "N students didn't take it before the deadline" (closed assignments only), linking
to the class view filtered to "Not taken".

## Explicit non-scope

- Limiting how many interviews run at the same time → spec 77 records it as a follow-up.
- Reminders and notifications → spec 00 (out of scope since intake round 1).

## Steps

1. Read the cited files; record the decisions above.

## Done when

- [x] Decisions §1–§6 are recorded and linked from README. [static]

## Log

- **2026-12-12** — Recorded by the planner from the user's design approval and the open-window / retake request.
