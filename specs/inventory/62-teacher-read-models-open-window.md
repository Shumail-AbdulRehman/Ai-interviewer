### `viva-teacher-window-read-models`
`server/src/viva/results/classView.ts`, `server/src/viva/results/teacherHome.ts` and `server/src/viva/contracts/dto.ts` — Project teacher deadlines, progress, grant statuses, counted marks and home attention from participants and their attempts.
**Use instead of:** recomputing the counted attempt, deadline or class counts in a controller or client.
**Added by:** spec 62.

### `viva-earlier-interview-projection`
`server/src/viva/results/studentReport.ts`, `server/src/viva/results/teacherActions.ts`, and `server/src/viva/contracts/dto.ts` — Load sibling attempt metadata for the requested report and project earlier completed interviews with their effective scores.
**Use instead of:** rebuilding attempt history or calculating effective marks in the client.
**Added by:** spec 62.

### `viva-open-window-teacher-read-tests`
`server/tests/classViewOpenWindow.test.ts` and `server/tests/vivaTeacherActions.test.ts` — Cover the eight class statuses, legacy slots, deadline and retake cutoffs, counted attempts, and earlier interview history through the report route with fakes.
**Use instead of:** a database or provider call to verify the pure projections and loader selection.
**Added by:** spec 62.
