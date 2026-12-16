### `viva-round4-student-report`
`client/src/pages/teacher/StudentReport.tsx` — Renders the teacher's report with assignment and roster navigation, review resolution, the verdict band and inline mark override, earlier interview links, and a transcript disclosure.
**Use instead of:** adding a second attempt report, mark editor, or earlier interview list.
**Added by:** spec 71.

### `viva-round4-probe-explanation`
`client/src/components/viva/ProbeTrail.tsx` — Restyles the ordered probe trail and uses `ProbeExplanation` for both verified per-answer explanations and older topic-level report payloads.
**Use instead of:** recomputing highlight offsets or duplicating the report's explanation panel.
**Added by:** spec 71.

### `viva-round4-student-report-tests`
`client/tests/studentReportRound4.test.tsx` and `client/tests/studentReportModel.test.ts` — Verify evidence styling and correction details, report links, Urdu runs, and the mark editor and its mutation. The model test loads the JSX scenarios with Vite.
**Use instead of:** requiring a live marking run or a new DOM test dependency to verify report behavior.
**Added by:** spec 71.
