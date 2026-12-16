### `viva-retake-service`
`server/src/viva/results/retakes.ts` — Exposes `retakesBodySchema`, `RetakesResponse` and `createGiveRetakes` for validated, audited bulk retake grants and renewal of unused grants.
**Use instead of:** writing retake grants or audit entries in controllers.
**Added by:** spec 61.

### `viva-retake-endpoint`
`server/src/routes/attemptReport.route.ts`, `server/src/controllers/attemptReport.controller.ts` and `server/src/viva/results/teacherActions.ts` — Expose `POST /api/viva-assignments/:assignmentId/retakes` to classroom owners and return granted and skipped participants.
**Use instead of:** the retired participant new-slot endpoint.
**Added by:** spec 61.

### `viva-retake-tests`
`server/tests/retakes.test.ts` — Verifies bulk grants, renewal, eligibility, authorization, validation, audit rollback, retry and retired-route behavior using the Express router and a fake database.
**Use instead of:** opening a PostgreSQL connection for retake API unit coverage.
**Added by:** spec 61.
