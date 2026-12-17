# Viva assignment interview pipeline

Teachers upload an assignment PDF and choose interview days and daily hours. Viva prepares the
interviews, assigns slots, and publishes the assignment. Students complete a spoken interview in
Urdu, English, or both. Teachers receive topic verdicts, transcript evidence, and a score out of 10.

## Prepare and publish

The teacher creates a draft, uploads a PDF with selectable text, and starts preparation through the
Viva assignment API. The API checks slot capacity and uses the shared private asset store for the PDF.
The `viva.prepare-assignment` job reads the PDF sections, validates a topic guide with source references,
prepares the fixed audio, schedules one slot per student, and publishes the assignment. The guide
contains understanding points, common wrong beliefs, a topic opener, and ideas for follow-up questions.
The teacher can poll the five checkpoints and retry failed preparation from the saved step.
[Viva assignment routes](../server/src/routes/vivaAssignment.route.ts) ·
[Preparation job](../server/src/viva/jobs/prepareAssignment.ts)

## Run the interview

A student joins during their scheduled window. The API reserves the attempt and issues a one-use
ticket for `/ws/interview`. The session freezes the topic guide on activation and uses a socket lease
to control which connection can write to the attempt. The server saves the transcript as turns finish.

The examiner plays prepared openers and acknowledgements. For each answer that needs judging,
ElevenLabs or AssemblyAI supplies the live transcript (`VIVA_LISTENING_PROVIDER`) and the examiner's voice
(`VIVA_VOICE_PROVIDER`). They can be different services. There is no
paid fallback: after several failed reconnects, or when its credits run out, the interview stops with an error. The streamed judge compares the answer against the guide and proposes a follow-up in the
student's context. Interview policy controls which topics to cover and when to close, with a plan of
5 to 11 minutes and up to 15 while important points are still open. A question the student does not understand is asked
again in easier words, then with an example, then in small parts. Each student gets another mix of questions. Follow-up text streams into the voice service.
The examiner probes the student's reasoning without revealing verdicts or teaching the answer.
A disconnect gives the student up to five minutes in total, over at most three returns. The clock stops meanwhile.
[Student routes](../server/src/routes/studentViva.route.ts) · [Live session](../server/src/viva/live/session.ts)

## Mark and review

Completion writes an outbox event in the same transaction as the attempt update. The worker dispatches
it to `viva.mark-attempt`. The marker uses the frozen guide and transcript, verifies quoted evidence
against the original answers, and can request one evidence repair. The server calculates the weighted
score out of 10. Teachers can see class-level results and individual reports, resolve a review flag,
record a score override with a reason alongside the AI score, and give a student a new slot.
[Completion](../server/src/viva/jobs/completeAttempt.ts) · [Marking](../server/src/viva/marking/markAttempt.ts) ·
[Teacher results](../server/src/routes/teacherResults.route.ts) · [Attempt reports](../server/src/routes/attemptReport.route.ts)

## Run the backend

Set the database and provider settings in `server/.env` using the example. From `server/`, run
`npm run worker:dev` to initialize the pg-boss queues and process jobs, then run `npm run dev` for HTTP
and WebSocket traffic. Both processes use the same queue database connection. Set
`ASSIGNMENT_INTERVIEWS_ENABLED=true` to allow new student socket starts and provide an ElevenLabs
voice ID for prepared and streaming audio. The worker checks for expired Viva sessions and stuck
marking jobs, dispatches the outbox, and reconciles pending asset deletions. The optional CV interview
has a separate `ENABLE_LEGACY_CV` flag.
[Worker](../server/src/jobs/worker.ts) · [Environment example](../server/.env.example) ·
[Pipeline design](planning/pipeline-design.md)
