### `viva-deadline-assignment-create`
`server/src/viva/contracts/dto.ts` and `server/src/viva/assignments/createAssignment.ts` — Parse a title and deadline, accept the older date-only request, validate the cutoff against the injected clock, and store the exact instant in `Assignment.dueAt` with all approved students enrolled.
**Use instead of:** introducing a separate assignment deadline field or calculating slot capacity during creation.
**Added by:** spec 60.

### `viva-open-window-grant-rows`
`server/src/viva/schedule/openWindowGrants.ts` — `openWindowGrantRows` builds single-attempt `ORIGINAL` grants with `slotStartsAt: null` from publication or enrollment to the deadline and skips participants with existing originals, including revoked grants.
**Use instead of:** building original grant rows or checking for existing originals in a caller.
**Added by:** spec 60.

### `viva-open-window-publication-and-enrollment`
`server/src/viva/schedule/scheduleStudents.ts`, `server/src/viva/schedule/reconcileStudentSlots.ts`, and `server/src/viva/jobs/prepareAssignment.ts` — Publish with grants in one serializable transaction, retry write conflicts, and enroll and grant access to late students through the existing reconciliation paths.
**Use instead of:** issuing grants in the worker or classroom approval controller.
**Added by:** spec 60.

### `viva-open-window-grant-tests`
`server/tests/openWindowGrants.test.ts`, `server/tests/vivaScheduleStudents.test.ts`, `server/tests/vivaPrepareAssignment.test.ts`, `server/tests/vivaReconcileStudentSlots.test.ts`, `server/tests/vivaCreateAssignment.test.ts`, and `server/tests/vivaContracts.test.ts` — Cover deadline requests, atomic publication and retry, late enrollment, cutoff boundaries, and preservation of existing slots with fakes.
**Use instead of:** accessing PostgreSQL or speech providers to verify the grant rules and job handoff.
**Added by:** spec 60.
