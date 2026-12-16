### `viva-round4-new-assignment`
`client/src/pages/teacher/NewAssignment.tsx` — Renders the course-scoped PDF and deadline form with a 23:59 default, the approved roster, an estimate, and the preparation overview. Reuses the current draft for replacement uploads and converts the local deadline to an ISO instant before creation.
**Use instead of:** a second assignment creation flow or separate upload and deadline screens.
**Added by:** spec 69.

### `viva-round4-preparation`
`client/src/pages/teacher/PrepareProgress.tsx` — Shows the four-row checklist from the existing prepare status, keeps the opening row current through publication, and offers an upload on the same draft when the worker cannot read the PDF.
**Use instead of:** a second status poller, checklist, or draft recovery route.
**Added by:** spec 69.

### `viva-round4-assignment-tests`
`client/tests/newAssignmentRound4.test.tsx` and `client/tests/newAssignmentRound4.test.ts` — Verify the creation payload, past and incomplete deadlines, default controls, and accessible preparation states. The Node entry loads the JSX cases through Vite.
**Use instead of:** adding a DOM dependency to check the create form and checklist.
**Added by:** spec 69.
