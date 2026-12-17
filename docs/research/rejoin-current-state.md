# Lost connections: how it works today

Read from the code on 2026-12-17, at commit 20aa7fe.

| Question | Today | Where |
| --- | --- | --- |
| Can a student come back? | Yes, with the same attempt, the saved answers and the same question | `session.ts` (`messages`, `replay`) |
| How long? | 2 minutes for each drop | `interviewPolicy.service.ts` `RESUME_WINDOW_MS`, and again in `useVivaVoice.ts` |
| How often? | No limit | – |
| Does the clock stop? | No. Time counts from the start | `session.ts` `elapsedSec`, `session.default.ts` `finishBy` |
| When does the server notice a silent drop? | After 20 to 40 seconds. Until then a return is refused with `SESSION_ALREADY_ACTIVE` | `viva.socket.ts` `HEARTBEAT_MS` |
| When does the browser notice? | Only when its socket closes. The server never answers a `ping` | `useVivaVoice.ts` |
| What ends an abandoned interview? | The worker, every 30 seconds, or the student's next visit | `sweepAbandoned.ts`, `studentAttemptRecovery.service.ts` |
| How is it marked? | As a finished interview. One good answer in four core topics gives 2.5 of 10 | `scoring.ts` |
| Does the teacher know? | No | `markAttempt.ts` `reviewReasons` |
| How many from one network? | 4 open connections and 12 new ones a minute | `operational.middleware.ts` |

Traps for the builder:

- Old tabs treat an unknown message type as a fault and reconnect, so a new type may only go to a tab that asked for it. Extra fields in `ready` are ignored.
- The server refuses a `ping` with an unknown field. The new server has to be live before the new website.
- `finishBy` is checked in five places. The plan puts the offline minutes into it once, at the start, so those places stay as they are.
- The replay works out the time of every stored message. With a stopped clock, only the drops before that message may be taken off.
- `lastActivityAt` is renewed every 10 seconds. After a server crash it is the best guess of when the student was last there.
- The length of an interview is worked out in three places: `studentReport.ts`, `classView.ts`, `studentInterviews.ts`.
