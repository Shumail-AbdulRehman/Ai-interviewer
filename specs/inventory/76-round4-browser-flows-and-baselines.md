### `viva-round4-retake-browser-flow`
`client/e2e/teacher-retake.spec.ts`, `client/e2e/fixtures/workspace.ts` — Exercise bulk deadline retakes in Class Results, including a student starting an interview between selection and submission. The fixture records one bulk request and updates the roster for both outcomes.
**Use instead of:** a second retake mock or separate requests for each student in browser workflows.
**Added by:** spec 76.

### `viva-round4-deadline-browser-flows`
`client/e2e/teacher-create.spec.ts`, `client/e2e/teacher-results.spec.ts`, `client/e2e/teacher-report.spec.ts`, and `client/e2e/student-interview.spec.ts` — Verify deadline-only creation and publication, class charts and status, report evidence and mark overrides, student admission and completion, retake discovery, and same-connection topic progress through the existing HTTP and socket fixtures.
**Use instead of:** separate round-4 workflow suites or a live service for browser regression tests.
**Added by:** spec 76.

### `viva-round4-screen-baselines`
`client/e2e/fixtures/screens.ts`, `client/e2e/a11y.spec.ts`, `client/e2e/visual.spec.ts`, and `client/e2e/visual.spec.ts-snapshots/` — Open controlled browser states for axe at 1440px and 390px and keep 16 Playwright snapshots across the eight screens reviewed against the round-4 design.
**Use instead of:** independent screen setup or hand-maintained screenshot artifacts.
**Added by:** spec 76.
