# Spec 07 — Client API layer and DTO types

**Status:** Done
**Depends on:** Spec 00
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/api/viva.api.ts`, `client/src/lib/vivaTypes.ts`, `client/src/lib/vivaQueryKeys.ts`, `client/tests/vivaApi.test.ts`, `specs/inventory/07-client-viva-api.md`
**Reuses:** `ARCHITECTURE.md#http-api-contract`, `client/src/api/platform.api.ts`, `INVENTORY.md#api-base-url`, `INVENTORY.md#user`

## Goal

Every endpoint in the HTTP API contract has one typed client function and one react-query key, so screen specs never
hand-build a request.

## Scope

- `vivaTypes.ts`: TypeScript types for every DTO in `ARCHITECTURE.md#http-api-contract` (`AssignmentSummary`,
  `PrepareStatus`, `TeacherHome`, `ClassView`, `StudentRow`, `TopicGuideView`, `StudentReport`,
  `StudentInterviewCard`, request bodies). Verdicts and statuses as string-literal unions, not enums (client tests run
  with type stripping).
- `viva.api.ts`: one function per endpoint (create assignment, upload PDF with progress callback, start/retry prepare,
  get prepare status, teacher home, class view, topics, report, set score, resolve review, new slot, retry marking,
  student interviews, join). Uses the existing axios instance and bearer token helper from `platform.api.ts` /
  `getUserAccessToken`. Errors are normalised to `{code, message, details}` using the server's error codes
  (`NOT_ENOUGH_TIME`, `PDF_NO_TEXT`, `WINDOW_CLOSED`, `NOT_OPEN_YET`, …).
- `vivaQueryKeys.ts`: key factory (`vivaKeys.home(classroomId)`, `.class(id)`, `.report(attemptId)`, …) so mutations
  invalidate the right queries.
- A pure helper `toApiError(unknown)` and a pure `buildCreateAssignmentBody(form)` (HH:MM, dates, `all` students) that
  the tests cover.

## Explicit non-scope

- The live socket client → spec 24. Any page or component → specs 13, 25–31.
- Server endpoints → specs 15–18 (they implement the same contract from `ARCHITECTURE.md`).

## Reuse first

- Reuse the existing axios instance and auth header logic in `client/src/api/platform.api.ts`; do not create a second
  HTTP client. Reuse `client/src/const/url.ts` for the base URL.

## Steps

1. Write the types from the contract table, field for field.
2. Write the API functions and key factory.
3. Unit-test the pure helpers.

## Done when

- [x] `node --experimental-strip-types --test tests/vivaApi.test.ts` passes: `buildCreateAssignmentBody` emits
      `dailyStart: "09:00"` and `studentIds: "all"` for the default form; `toApiError` maps an axios 422 with
      `NOT_ENOUGH_TIME` to `{code, details: {needed, available}}` and a network failure to `{code: "NETWORK"}`. [unit]
- [x] `npm test` (client) passes with 0 failures; count in the Log. [unit]
- [x] Every row of the API contract table has a function in `viva.api.ts` (checked by reading; list in the Log). [static]
- [x] `specs/inventory/07-client-viva-api.md` lists types, functions and query keys. [static]
- [x] `npx tsc -b` and `npm run lint` pass with 0 errors and no new warnings. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Implemented the Viva DTOs, API functions, React Query keys and pure request/error helpers. Verified all
  14 architecture rows against `viva.api.ts` by method and path, in contract order.
  - Assignment create, PDF upload, and prepare POST and GET use `createAssignment`, `uploadPdf`, `startPrepare` and
    `getPrepareStatus`.
  - Teacher home, assignment class, topics and attempt report use `getTeacherHome`, `getClassView`, `getTopics` and
    `getReport`.
  - Score, review resolution, new slot and marking retry use `setScore`, `resolveReview`, `newSlot` and `retryMarking`.
  - Student cards and join use `getStudentInterviews` and `joinInterview`.
  - The focused client file passed 4 tests. The full client suite passed 21 tests, with 0 failures and 0 skips.
    `npx tsc -b`, `npm run lint` and `npm run build` passed. Lint reported 0 errors and the same 28 pre-existing warnings.
  - Reuse clarification. The platform module wraps the shared Axios export rather than exporting a configured client
    instance. Viva calls the existing `apiGet`, `apiPost` and `apiUpload` wrappers for the base URL, auth and progress.
    Upload uses the existing `assignmentPdf` form field. The two pure helpers live alongside their DTOs and are
    re-exported by the API module so Node tests can import them without initializing browser auth.
  - Where the architecture table abbreviates nested DTOs or nullability, the client mirrors the existing spec 03
    schemas. Score override, review resolution and marking retry return `void` to the client because the contract
    defines no response DTO for them. The form uses the create design's 16:00 default end time and preserves
    date-only inputs.
  - No deferred criteria. GitHub issue and PR steps were skipped because the repository has no remote.
