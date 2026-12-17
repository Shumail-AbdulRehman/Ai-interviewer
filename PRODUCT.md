# AI Interviewer — oral assessment / viva

Updated 2026-09-26. Current source remains authoritative for implemented behavior.

## Product flow

Teacher creates a classroom → students request access → teacher approves students → teacher creates an assignment and uploads its PDF → AI drafts an assessment plan → teacher edits and reviews objectives → teacher publishes → eligible students complete an adaptive voice viva → worker evaluates the transcript → teacher reviews evidence and transcript.

Students do not upload solutions, source files, archives, or repository URLs.

## Screens

A teacher can have many courses, and each course has its own students and assignments. The sidebar follows that: all courses, then the open course with Overview, Assignments and Students. The Students page shows every student's mark per assignment. A student report always shows the full, searchable transcript as a section of the page.

A student has a home page for the whole term, a page per course, and a Get ready page that checks the microphone and sound before every interview. Phone and laptop are equally supported.

## Assignment and assessment plan

An assignment contains title, instructions, private PDF/material text/hash, deadline, interview durations, revision information, and an assessment plan. The plan has 4–7 objectives, each with `id`, `title`, `description`, and 2–6 `expectedKnowledge` items. All objectives count equally. There are no weights, required flags, criterion paragraphs, or question tracks.

The generator receives title, teacher instructions and extracted PDF text. Scanned PDFs without useful selectable text fail clearly; OCR is outside scope. The teacher can edit objective titles, descriptions, and knowledge lists, save drafts, regenerate, review, and publish. Publication requires a valid current reviewed plan, PDF text, future deadline, valid durations and an active approved student. Published assignments stay immutable.

## Eligibility, deadlines and retakes

- Authentication and active classroom membership are checked by the backend.
- Publication creates participants and original access grants, one attempt by default.
- `dueAt` is the last instant before which an interview may **activate**, not a completion deadline. Starting at or after it is rejected.
- A reservation alone does not extend the start deadline. Activation rechecks eligibility and consumes the allowance.
- An activated interview may continue beyond the assignment due time. Its `finishBy` is activation time plus maximum duration.
- The common technical finalization grace is 30 seconds; it does not allow additional questions or a new interview.
- Retakes require an explicit teacher grant and can have a student-specific window after the original due date. Old attempts remain available; the assignment deadline does not change.
- Abandoning an activated interview normally consumes the attempt. Reservation cancellation does not.

## Interview intelligence

The server chooses the objective and action. Structured semantic analysis of the latest answer informs navigation; answer word count is never a correctness proxy. Questions use assignment context, all objectives, current progress and up to six recent Q/A turns. A short correct answer can progress; misconceptions and partial answers can trigger a focused follow-up. No more than three consecutive probes remain on one objective. Weaker objectives can be revisited.

Live analysis is navigation metadata, not a final grade. Missing or invalid analysis is conservatively treated as unknown. Early completion requires meaningful semantic evidence across objectives and at least `max(1, targetDurationMinutes - 2)` minutes; maximum duration always wins.

## Language and audio

The interviewer uses conversational Pakistani Urdu with normal English technical terms. Students may use Urdu, English or both. Technical understanding is assessed; fluency, grammar, accent, pronunciation, speaking confidence, hesitation and code switching are not grading criteria.

Keep PCM capture → backend WebSocket → ElevenLabs realtime STT and VAD commit → persisted answer → question generation → persisted question → MP3 TTS → playback acknowledgement → listening. The microphone stays gated during assistant playback. Browser loudness only starts capture; ElevenLabs VAD ends the answer after a pause, and the student can explicitly finish it. No barge-in is included. When `VIVA_RECORD_AUDIO` is on, both voices are stored as private files, the student is told before starting, only the teacher of the course can listen, and the files are deleted after `VIVA_RECORDING_DAYS` (90). Otherwise raw audio is not stored.

## Results

The separate evaluator receives the frozen assignment, objectives, expected knowledge and complete numbered transcript. It returns objective scores from 0 to 4 with concise reasons and student-message evidence. The backend validates objective coverage, integer scores and references, then computes:

`round(sum(objective scores) / (objective count × 4) × 100)`

Students see that an interview is finished and sent to their teacher. They see no mark and no feedback, anywhere. Teacher views include those scores, supporting answers and questions, full transcript and retake controls. Neither view exposes hidden model reasoning or provider prompts.

## Preserved infrastructure and scope

Supabase auth, role/membership authorization, participants/grants, revision snapshots, secure single-use tickets, socket ownership/epoch/leases, recovery, playback acknowledgements, outbox/worker retries, audit records and private assignment storage remain.

No code execution, repository ingestion, plagiarism detection, webcam proctoring, ranking, OCR or heavy rubric system is part of this MVP. See [the source audit](PROJECT_FLOW_AND_IMPLEMENTATION_AUDIT.md) for implementation details and limitations.
