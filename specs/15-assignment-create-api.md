# Spec 15 — Assignment create and prepare API

**Status:** Done
**Depends on:** Spec 03, Spec 09
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/routes/vivaAssignment.route.ts`, `server/src/controllers/vivaAssignment.controller.ts`, `server/src/viva/assignments/createAssignment.ts`, `server/src/viva/assignments/prepareStatus.ts`, `server/tests/vivaCreateAssignment.test.ts`, `specs/inventory/15-assignment-create-api.md`
**Reuses:** `ARCHITECTURE.md#http-api-contract`, `server/src/viva/contracts/dto.ts`, `server/src/viva/schedule/slots.ts`, `server/src/viva/queues.ts`, `INVENTORY.md#pdf-upload`, `INVENTORY.md#pdf-text`, `INVENTORY.md#auth-middleware`, `INVENTORY.md#authorization`, `INVENTORY.md#rate-limit`

## Goal

A teacher can create an assignment with only title, dates, daily hours and students, upload its PDF (scans rejected
immediately), start preparation, and poll its progress.

## Scope

Endpoints from the contract table (`/classrooms/:classroomId/viva-assignments`, `/viva-assignments/:id/pdf`,
`/viva-assignments/:id/prepare` POST and GET):

- Create: validates body with `dto.ts`; teacher must own the classroom; `studentIds: "all"` = every approved member;
  computes capacity with `slots.capacity` and returns 422 `NOT_ENOUGH_TIME {needed, available}` when short; creates the
  `Assignment` (status `DRAFT`, timezone from `VIVA_TIMEZONE`, min 5 / max 10 minutes) and `AssignmentParticipant` rows.
- PDF: reuse the upload middleware + extraction; store the asset; 422 `PDF_NO_TEXT` when extracted text is under ~200
  characters; one PDF per viva assignment (replacing deletes the old asset through the existing asset operations).
- Prepare (POST): requires a PDF; sets `prepareStatus PREPARING`, resets attempts when retrying from `FAILED`, enqueues
  `viva.prepare-assignment` with the injected queue sender **after** the transaction commits; 202 with status.
- Prepare (GET): maps `prepareStatus/prepareStep/prepareError` to the `PrepareStatus` DTO with the 5 user-facing steps
  ("Read the PDF", "Found N topics", "Preparing the opening questions", "Schedule N students", published).
- Rate limits: create 20/h, pdf 12/h, prepare 10/h per user (existing helper).
- Logic in `viva/assignments/*` with `deps`; controller only parses, calls, maps errors.

## Explicit non-scope

- The prepare job itself → spec 19. Mounting the router in `app.ts` → spec 23 (tests mount it on a local express app).
- Old routes (`generate`, `review`, `publish`) removal → spec 23.

## Reuse first

- Upload middleware, PDF extraction, asset operations and authorization helpers listed in Reuses. Do not write a new
  multipart handler or ownership query.

## Steps

1. Services with `deps`; 2. controller + router; 3. tests mounting the router on an express app with fake services and
   fake auth (inject a user), plus service tests with a fake db.

## Done when

- [x] `node --import tsx --test tests/vivaCreateAssignment.test.ts` passes: valid create returns `AssignmentSummary`
      with state `preparing` (a DRAFT with no guide maps to `preparing`); short capacity →
      422 with numbers; a non-owner → 403; a scanned PDF (fake extractor returns "") → 422 `PDF_NO_TEXT`; prepare
      without a PDF → 409; prepare enqueues exactly one job after commit; GET prepare maps each step to the 5 UI steps. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [x] `specs/inventory/15-assignment-create-api.md` lists routes, services and error codes. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Added teacher-authorized draft creation and participant selection, PDF upload and replacement, the
  preparation trigger, and the five-step status endpoint. Creation uses the existing active classroom teacher helper,
  which is how the current classroom model represents its owner, and treats active student memberships as approved.
  Duplicate explicit IDs count once and IDs outside that membership set return `INVALID_STUDENTS`. Required legacy
  fields receive empty instructions and UTC calendar bounds. Slot capacity uses the Viva dates, hours, and timezone.
- The inventory points to the generic upload middleware, but the existing size-limited `assignmentPdfMiddleware` is
  exported from the assignment controller. The router reuses that export with the client's `assignmentPdf` field.
  The shared extractor returns unpaginated text, so the upload path reads the page count from metadata using the
  installed PDF parser after the text passes the 200-character check. PDF replacement writes deletion operations in
  the same transaction as the replacement. It is allowed before preparation or after a PDF/guide-stage failure
  before a guide exists. Once a guide exists, the upload is frozen so retries can resume from persisted work.
- Preparation POST claims the draft by version, commits before sending, and returns the current status on repeat
  requests. A reported enqueue failure saves a retryable `FAILED` state and preserves the PDF. Direct enqueue has a
  crash window between commit and send, consistent with the architecture's preparation queue boundary. Spec 23
  should mount `await vivaAssignmentRouter(send)` with its pg-boss sender and keep the multipart middleware
  available when removing the old assignment routes. The preparation job remains in spec 19.
- Passed **13 of 13** focused tests and **249 of 249** server unit tests with zero failures or skips. Server typecheck
  and build passed. The server has no lint script. No tagged checks were deferred. GitHub steps were skipped because
  the repository has no remote.
