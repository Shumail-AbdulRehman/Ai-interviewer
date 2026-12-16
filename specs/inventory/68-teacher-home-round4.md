### `viva-round4-teacher-home`
`client/src/pages/teacher/Home.tsx` — Renders the selected course's greeting, attention actions, deadline table, taken counts and feedback using the round-4 primitives. The table uses compact cell padding when the sidebar first appears. The missed-deadline action sends `classroomId` and `filter=not_taken` to class results. Spec 70 owns applying the filter on arrival.
**Use instead of:** a separate teacher assignment overview or a second implementation of attention actions.
**Added by:** spec 68.

### `viva-round4-teacher-home-tests`
`client/tests/teacherHomeRound4.test.tsx` and `client/tests/teacherHomeRound4.test.ts` — Render Home with seeded React Query data to verify attention markers and actions, deadline rows, progress, status and feedback.
**Use instead of:** a live API to verify the Home markup and links.
**Added by:** spec 68.

### `viva-round4-teacher-home-browser-checks`
`client/e2e/fixtures/screens.ts`, `client/e2e/visual.spec.ts` and `client/e2e/teacher-results.spec.ts` — Use the populated Needs you section to open Home for accessibility and screenshots, check the responsive greeting sizes, and verify the Give retake destination with mocked HTTP. The destination filter check is marked for re-enabling in spec 70.
**Use instead of:** a separate Home browser fixture or a duplicate retake navigation flow.
**Added by:** spec 68.
