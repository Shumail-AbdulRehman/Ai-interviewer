# Spec 09 — Slot scheduler

**Status:** Done
**Depends on:** Spec 02
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/viva/schedule/slots.ts`, `server/src/viva/schedule/scheduleStudents.ts`, `server/src/viva/schedule/scheduleStudents.default.ts`, `server/tests/vivaSlots.test.ts`, `server/tests/vivaScheduleStudents.test.ts`, `specs/inventory/09-slot-scheduler.md`
**Reuses:** `ARCHITECTURE.md#data-model`, `ARCHITECTURE.md#seams`

## Goal

Give every student one interview slot inside the teacher's days and daily hours, spread evenly, stored as an
`ORIGINAL` access grant; and find the next free slot for a "Give new slot" request.

## Scope

- `slots.ts` (pure, timezone-aware with the assignment's IANA `timezone`; use `Intl`/`Temporal`-free date math via
  the existing approach in the code base or a small helper, no new dependency):
  - `capacity({from, to, dailyStartMinute, dailyEndMinute, slotMinutes: 12})` → number of slots and available minutes.
  - `planSlots({students, window, now, existingSlots})` → one slot start per student. Slots are 12 minutes apart (10 max
    interview + 2 buffer). When capacity exceeds need, spread students evenly across days and hours (not all on the
    first morning) and leave the last 12 minutes of each day free. Never schedule in the past (first slot ≥ now + 60
    min). Deterministic order: students sorted by name then id, so re-runs give the same plan.
  - `nextFreeSlot({window, taken, now, horizonDays: 7})` → the earliest free slot ≥ now + 60 min within daily hours,
    up to 7 days after the window if the window has passed; `null` if none.
  - Join window per slot: opens 5 min before, closes 15 min after (`opensAt`, `closesAt`).
- `scheduleStudents(deps)({assignmentId})`: loads participants without an active grant, calls `planSlots`, writes
  `ORIGINAL` grants (`slotStartsAt`, `opensAt`, `closesAt`, `maxAttempts` 1) in one transaction; idempotent (a student
  who already has an `ORIGINAL` grant is skipped). Returns counts. Throws `NOT_ENOUGH_TIME` with needed/available
  minutes when capacity < students.

## Explicit non-scope

- The HTTP capacity check on create → spec 15 (calls `capacity`). "Give new slot" endpoint → spec 18 (calls
  `nextFreeSlot`). Notifications → spec 00 (user: out of scope).

## Reuse first

- Existing `InterviewAccessGrant` + `AssignmentParticipant` models; do not add a slot table. Check
  `client/src/lib/classroomTime.ts` and server code for existing timezone helpers before writing one.

## Steps

1. Write the pure functions with an injected `now`.
2. Write `scheduleStudents` with an injected db client; transaction + idempotency.
3. Tests for both.

## Done when

- [x] `node --import tsx --test tests/vivaSlots.test.ts` passes: 3 days × 09:00–16:00 gives capacity 105 (35/day with
      the last 12 min free); 42 students are spread across all 3 days; no slot is before now + 60 min; a 22:00–23:00
      window in Asia/Karachi produces correct UTC instants; `nextFreeSlot` skips taken slots and returns null when the
      horizon is full; join window = −5/+15 min. [unit]
- [x] `node --import tsx --test tests/vivaScheduleStudents.test.ts` passes: grants are created for unscheduled
      students only; a second run creates none; capacity shortfall throws `NOT_ENOUGH_TIME` with numbers. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [x] `specs/inventory/09-slot-scheduler.md` lists the exports. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Added timezone-aware capacity, even slot placement, earliest-free retake lookup, and shared
  join windows. The scheduler creates original grants in a serializable Prisma transaction and retries write conflicts.
  It skips anyone with an original grant on record or a non-revoked, unexpired retake, and uses non-revoked grants
  with slot timestamps as occupied starts.
- The explicit 35-per-day example determines the end-of-day boundary. With a 16:00 close, the last allowed start is
  15:48, at the beginning of the final 12-minute block. Reserving that entire block would reduce capacity to 34.
  Available minutes count complete usable slots, so partial blocks cannot mask a shortfall.
- The existing timezone conversion lives in the client package. The server follows its nearby-offset approach with
  built-in `Intl` and UTC calendar arithmetic. It skips nonexistent local starts and uses the earlier instant for a
  repeated local start. Retake extensions apply once the one-hour cutoff reaches the last day's closing time, through
  the seventh calendar day after that date by default.
- Slot tests passed **7 of 7**, transaction tests passed **4 of 4**, and the full server suite passed **160 of 160**.
  Server typecheck had zero errors and the build passed. No checks were deferred. Issue and PR steps were skipped
  because the repository has no remote.
