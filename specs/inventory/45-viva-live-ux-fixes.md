### Late enrollment and scheduling

`server/src/viva/schedule/scheduleStudents.ts` enrolls eligible late members and creates slots in the same transaction.
`server/src/viva/schedule/reconcileStudentSlots.ts` uses the scheduler after approval, from the worker sweep, and from
the targeted `server/scripts/backfillVivaStudentSlots.ts` script.

### Classroom invitations

`client/src/components/viva/InviteStudents.tsx` generates and copies the existing classroom invite link.
`client/src/components/viva/InviteStudentsHint.tsx` sends teachers from zero-student assignment states to the roster.
`client/src/lib/shellModel.ts` provides the roster destination shared by the sidebar and hints.

### Preparation recovery

`server/src/viva/jobs/prepareAssignment.ts` stores retry details and configures expiration and heartbeats.
`server/src/viva/jobs/sweepStalledPreparation.ts` marks preparations that lost their worker delivery as retryable.
`client/src/lib/newAssignmentModel.ts` derives the automatic retry notice.
