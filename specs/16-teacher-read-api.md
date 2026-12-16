# Spec 16 — Teacher read API: home, class view, topics

**Status:** Done
**Depends on:** Spec 02, Spec 03
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/routes/teacherResults.route.ts`, `server/src/controllers/teacherResults.controller.ts`, `server/src/viva/results/teacherHome.ts`, `server/src/viva/results/classView.ts`, `server/src/viva/results/topicsView.ts`, `server/tests/vivaClassView.test.ts`, `server/tests/vivaTeacherHome.test.ts`, `specs/inventory/16-teacher-read-api.md`
**Reuses:** `ARCHITECTURE.md#http-api-contract`, `server/src/viva/contracts/dto.ts`, `server/src/viva/contracts/marking.ts`, `server/tests/vivaFixtures.ts`, `design/v3/home.html`, `design/v3/results.html`, `design/v3/plan.html`

## Goal

The three teacher read endpoints return exactly what the home, class view and topics screens show, computed on the
server from participants, grants, attempts and evaluations.

## Scope

- `GET /teacher/home?classroomId=` → `TeacherHome`. Attention items, in this order: `missed` (participants whose latest
  grant closed with no attempt and no newer grant; names listed), `review` (READY evaluations with `needsReview` and no
  `reviewResolvedAt`), `marking_failed`, `prepare_failed`, `ready` (assignments READY whose first slot is in the future,
  shown until it starts). Assignment summaries with done/total/missed/median and state.
- `GET /viva-assignments/:id/class` → `ClassView`. Effective result per participant = primary attempt's READY
  evaluation. Per topic: understood/partly/not counts from verdicts; `commonMistake` = the wrong belief matched by the
  most students' wrong statements (text from the guide, count = distinct students); null when no wrong statements; topics
  sorted by not-understood share descending. Distribution: 11 bins by `floor(effective score)` (10 in bin 10). Median,
  below-5 count, interviewed, avg duration. `students[]` = `StudentRow` with topic verdicts in the class-weakest topic
  order and status mapping (marked / edited when a teacher score exists / in_interview / scheduled / missed / marking /
  marking_failed); default sort score ascending, unmarked last.
- `GET /viva-assignments/:id/topics` → `TopicGuideView` (guide without probe ideas; PDF file name).
- Teacher must own the assignment's classroom (existing authorization helper).
- Aggregation in pure functions over plain rows (`classView.ts` etc. take loaded rows), loaders separate, so tests use
  fixtures without a database.

## Explicit non-scope

- Report, score override, review resolve, new slot, marking retry → spec 18. Mounting → spec 23.

## Reuse first

- Fixtures from spec 03 for guides and marking results. Authorization middleware as listed in the inventory.

## Steps

1. Pure aggregators + tests. 2. Loaders with `deps`. 3. Controller + router + a router test with fake services.

## Done when

- [x] `node --import tsx --test tests/vivaClassView.test.ts` passes: counts per topic match fixtures; the most common
      mistake counts distinct students; topics are weakest first; a teacher score overrides the AI score in the
      distribution and median; unmarked students sort last; StudentRow verdict order follows the topic order. [unit]
- [x] `node --import tsx --test tests/vivaTeacherHome.test.ts` passes: a missed student with a newer RETAKE grant is not
      listed as missed; resolved reviews are not listed; item order is missed, review, marking_failed, prepare_failed,
      ready. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [x] `specs/inventory/16-teacher-read-api.md` lists routes and aggregator functions. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Implemented the teacher home, class view, and topics endpoints with pure aggregators, injected
  Prisma loaders, and Express routing. Access requires classroom ownership and the existing active teacher
  membership check. Production dependency wiring lives in the owned router, following spec 15. App mounting
  remains assigned to spec 23.
- The version 4 marking result stores point evidence, so topic verdicts come from the existing scoring helper.
  Unasked topics stay out of topic shares, and ties preserve guide order. Effective scores come from the primary
  READY evaluation. Medians are rounded to one decimal for the DTO. Interview progress counts completed interviews
  while marking is pending or failed. Assignments with live interviews or pending marks remain running after slots
  close so home polling can pick up the outcome.
- The roster has no roll-number column, so rows return the contract's nullable `roll` field. Loaders identify Viva
  assignments by their interview dates, which also includes drafts before preparation starts. The topics endpoint
  returns 409 `TOPICS_UNAVAILABLE` until it has a valid guide and an active PDF because the DTO requires both.
- The class view passed 5 focused tests and teacher home passed 6, including loader and router coverage with fakes.
  The full server unit suite passed 260 tests with 0 failures and 0 skips. Server typecheck and build passed.
  The server has no lint script. There were no tagged checks to defer. GitHub issue and PR steps were skipped
  because the repository has no remote.
