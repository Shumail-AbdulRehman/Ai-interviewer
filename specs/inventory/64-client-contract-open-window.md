### `viva-open-window-dtos`
`client/src/lib/vivaTypes.ts` — Defines the deadline create request, teacher assignment summaries, class row statuses, earlier attempts, and student interview windows, including legacy slot timestamps when present.
**Use instead of:** duplicating deadline, progress, attempt-history, or grant-state fields in screen types.
**Added by:** spec 64.

### `viva-deadline-create-request`
`client/src/lib/vivaTypes.ts` and `client/src/api/viva.api.ts` — `buildCreateAssignmentBody` trims the title and preserves the deadline. `createAssignment` uses the builder before posting so extra form fields are excluded from the request.
**Use instead of:** serializing assignment form state directly into a create request.
**Added by:** spec 64.

### `viva-bulk-retake-api`
`client/src/api/viva.api.ts` and `client/src/lib/vivaQueryKeys.ts` — Expose `giveRetakes(assignmentId, body)` and its assignment-scoped mutation key. The call returns the server's granted and skipped lists.
**Use instead of:** assembling retake requests in a page or making one request per student.
**Added by:** spec 64.

### `viva-open-window-contract-tests`
`client/tests/openWindowContract.test.ts` — Verifies the assignment body builder and checks both the create and bulk-retake requests through a fake platform transport, including both retake outcome lists.
**Use instead of:** calling a live server to check the client contract.
**Added by:** spec 64.

### `viva-open-window-browser-fixtures`
`client/e2e/fixtures/vivaData.ts` and `client/e2e/fixtures/workspace.ts` — Provide typed deadline and student-window data and mock the create and bulk-retake routes, including granted and skipped results.
**Use instead of:** defining separate deadline and retake payloads in browser tests.
**Added by:** spec 64.
