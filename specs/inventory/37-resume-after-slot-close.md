### `viva-student-resume-eligibility`
`server/src/viva/student/studentInterviews.ts` and `server/src/viva/student/joinInterview.ts` — `resumableStudentAttempt(grant, now)` supplies the resumable attempt and its effective deadline to the student list and join service.
**Use instead of:** applying slot admission limits to active attempt resumes.
**Added by:** spec 37.

### `viva-student-rejoin-deadline`
`server/src/viva/contracts/dto.ts`, `client/src/lib/vivaTypes.ts`, and `client/src/lib/myInterviewModel.ts` — `StudentInterviewCard.rejoinUntil` carries the exclusive deadline for Rejoin, which `interviewBoundary` uses for the action, countdown, and refresh.
**Use instead of:** inferring the attempt deadline from the slot closing time.
**Added by:** spec 37.

### `viva-student-resume-tests`
`server/tests/vivaStudentInterviews.test.ts` and `client/tests/myInterviewModel.test.ts` — Verify post-slot ticket issuance, both exclusive attempt deadlines, grant revocation or replacement, and the Rejoin action and countdown.
**Use instead of:** requiring a database, live provider, or browser to verify the deadline rules.
**Added by:** spec 37.
