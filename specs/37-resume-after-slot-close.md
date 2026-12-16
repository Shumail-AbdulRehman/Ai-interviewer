# Spec 37 — Resume after slot close

**Status:** Done
**Depends on:** 33
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `specs/inventory/37-resume-after-slot-close.md`
**Reuses:** `server/src/viva/student/joinInterview.ts`, `server/src/viva/student/studentInterviews.ts`, `server/src/viva/live/session.default.ts`, `server/tests/vivaStudentInterviews.test.ts`, `client/src/lib/myInterviewModel.ts`, `client/tests/myInterviewModel.test.ts`

## Goal

Let a student resume an active interview after its admission window closes while the attempt's resume and finish
deadlines both remain open.

## Scope

- Allow an eligible RESUME ticket before applying the START admission cutoff. Continue enforcing membership,
  the current grant, attempt ownership, socket epoch and deadline checks.
- Keep the card and Rejoin action usable during the attempt's resume window. Carry the relevant attempt deadline
  if the existing slot fields cannot represent it.
- This spec may edit the referenced student Viva modules and their unit tests, the associated student card DTO
  in `server/src/viva/contracts/dto.ts` and `client/src/lib/vivaTypes.ts`, and the card rendering in
  `client/src/pages/student/MyInterview.tsx`.

## Explicit non-scope

- Slot generation stays with spec 09, attempt timing with spec 22, and marking with spec 21. Keep first-time admission and the legacy CV flow.
- Browser suite changes stay with spec 33.

## Steps

1. Check the active attempt before the slot cutoff in the join path.
2. Project the same resume eligibility on the student card and use the attempt boundary for Rejoin.
3. Add fake-clock coverage for before and after each deadline and for a replaced grant.

## Done when

- [x] The server tests show that a closed slot with a resumable attempt returns a RESUME ticket. Closed slots without
      a resumable attempt and revoked or superseded grants cannot issue a ticket. [unit]
- [x] The client model tests show that Rejoin survives the admission cutoff and stops at the attempt boundary. [unit]
- [x] Both unit suites, typechecks and builds pass. Client lint passes. [static]

## Log

- **2026-12-11** — The student join service checks the current grant for a resumable attempt before applying the
  START window. The student list uses the same check and supplies `rejoinUntil`, the earlier of `resumeUntil` and
  `finishBy`. The Rejoin button, countdown, and page refresh use that exclusive boundary. Cards from older responses
  without `rejoinUntil` retain the previous display fallback to `closesAt`.
- The HTTP API table in `ARCHITECTURE.md` describes START admission only. Spec 37 extends the same endpoint for RESUME
  within the existing socket deadlines. The architecture file is outside this spec's edit scope. Socket activation
  already checks ticket ownership, the current grant, socket epoch, lease, and both deadlines. The page already
  schedules its refresh through the view model, so the boundary update required no page or socket changes.
- Focused unit tests passed (16 server and 10 client). Both full unit suites passed (287 server and 95 client), with
  zero failures or skips. Server `npm run typecheck`, client `npx tsc -b`, both `npm run build` commands, and client
  `npm run lint` passed. Client lint reported zero errors and the 17 existing warnings in untouched files.
- No requirements-tagged checks applied. Browser coverage belongs to spec 33. GitHub issue and PR steps were skipped
  because the repository has no remote.
