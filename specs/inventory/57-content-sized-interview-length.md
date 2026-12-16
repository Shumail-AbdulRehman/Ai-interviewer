### `viva-interview-budget`
`server/src/viva/live/interviewBudget.ts` — `interviewBudget(guide)` returns the content-based target, the soft close with open-topic grace, and the ten-minute hard close.
**Use instead of:** fixed interview minimums or separate duration estimates in session and student API code.
**Added by:** spec 57.

### `viva-content-sized-policy`
`server/src/viva/live/policy.ts` and `server/src/viva/live/session.ts` — Close when the core outcomes are decided, limit confirmation to one probe, and use the frozen guide's budget for the notice and close.
**Use instead of:** waiting out a minimum duration or calculating closing deadlines in the socket transport.
**Added by:** spec 57.

### `viva-student-duration-estimate`
`server/src/viva/student/studentInterviews.ts`, `server/src/viva/contracts/dto.ts`, `client/src/lib/vivaTypes.ts` and `client/src/pages/student/MyInterview.tsx` — Project `estimatedDurationSec` from the guide and display it in rounded minutes while retaining `durationSec` for completed interviews.
**Use instead of:** deriving a student estimate from slot spacing or a completed attempt's duration.
**Added by:** spec 57.

### `viva-interview-budget-tests`
`server/tests/vivaInterviewBudget.test.ts`, `server/tests/vivaPolicy.test.ts`, `server/tests/vivaSession.test.ts` and `server/tests/vivaStudentInterviews.test.ts` — Cover the clamps, early close, confirmation limit, extra-topic boundary, frozen-guide deadlines, and card estimates.
**Use instead of:** calling a provider or database to verify the interview length rules.
**Added by:** spec 57.
