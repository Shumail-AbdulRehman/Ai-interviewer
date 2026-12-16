### `viva-wrong-answer-report-evidence`
`server/src/viva/results/studentReport.ts`, `server/src/viva/contracts/dto.ts` and `client/src/lib/vivaTypes.ts` — Project each verified mistake on its original answer with exact offsets, its explanation, correct idea, and any exposing question reference. Mark later answers that contain verified correction evidence.
**Use instead of:** taking the first mistake as the entire topic's explanation or reconstructing evidence from rewritten transcript text.
**Added by:** spec 42.

### `viva-probe-trail-display-model`
`client/src/lib/studentReportModel.ts` and `client/src/components/viva/ProbeTrail.tsx` — `probeTrailSteps` prepares highlighted answer runs and resolves each verified excerpt and its exposing question for the shared probe trail.
**Use instead of:** matching quote strings or resolving question references in report components.
**Added by:** spec 42.

### `viva-wrong-answer-report-tests`
`server/tests/vivaStudentReport.test.ts` and `client/tests/studentReportModel.test.ts` — Cover ordered evidence, multiple mistakes, exposing questions, later corrections, and rejection of unverified quotes.
**Use instead of:** relying on a live marking run to verify the report projection and display model.
**Added by:** spec 42.
