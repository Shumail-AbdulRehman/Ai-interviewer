### `viva-round4-class-results`
`client/src/pages/teacher/AssignmentClass.tsx` — Renders deadline states, class understanding, metrics, charts and the selectable roster. The `filter=not_taken` link selects the Not taken view. Retake submissions use the shared API and refresh the class and home queries.
**Use instead of:** building a separate gradebook, missed-deadline list or bulk-retake workflow.
**Added by:** spec 70.

### `viva-class-results-model`
`client/src/lib/classSummary.ts` — Exports `classSummary` for the majority and weakest-topic summary, `classFilter` and `classStudents` for filter and search results, and `marksCsv` for safe CSV serialization of effective scores.
**Use instead of:** recalculating class-level understanding in JSX, filtering the roster ad hoc or building another marks export.
**Added by:** spec 70.

### `viva-retake-panel`
`client/src/components/viva/RetakePanel.tsx` — `RetakePanel` validates the local deadline and submits the selected participant IDs, exact ISO cutoff and optional note. `RetakeFeedback` names granted and skipped students and shows skip reasons.
**Use instead of:** converting retake deadlines, collecting student IDs or translating API outcomes in another form.
**Added by:** spec 70.

### `viva-round4-class-results-tests`
`client/tests/classSummary.test.ts` and `client/tests/classResultsRound4.test.tsx` — Cover summary fallbacks, CSV, loading and deadline states, all eight status tags, the linked filter, and the retake form and response. The Node entry loads the render tests with Vite and the submission case intercepts the existing client's HTTP transport.
**Use instead of:** requiring live services to check Class Results or duplicating its test roster.
**Added by:** spec 70.
