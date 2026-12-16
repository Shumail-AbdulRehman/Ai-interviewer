# Round 5 redesign acceptance (2026-12-15)

**Accepted in tests.** Every screen was built from the approved `design/v3` and checked in a real browser with made-up data.
It has not yet been used with the real database, a real account or a real interview.

## Checks on the finished code

| Check | Result |
| --- | --- |
| Client unit tests | 205 of 205 |
| Server unit tests | 637 of 637 |
| Browser tests (Chrome, faked server answers) | 126 of 126: 46 flows and layouts, 40 accessibility, 40 screenshots |
| Typecheck and build, both packages | Pass |
| Client lint | 0 errors, 14 warnings |

The accessibility checks look for serious and critical problems on 20 screens at 1440 and 390 px. The layout checks open the same
20 screens at 320, 768, 901, 1024 and 1366 px and find none wider than the window. All 40 screenshots were looked at by eye.

## Faults the browser checks found, all fixed

- The Students page was 604 px too wide on a phone, and the results page 31 px too wide at 320 px.
- Sentences mixing Urdu and English were drawn in the wrong word order.
- On a small phone the live interview cut off its two buttons, and a long answer did not keep the newest words in view.
- Moving between pages sometimes lost the keyboard and screen reader position.
- Filter buttons were read out as one word, such as "All4".

## Which test covers which flow

All files are in `client/e2e/`.

| Flow | Test |
| --- | --- |
| Open a course and move between its pages | `teacher-courses`, "a teacher goes from all courses into one…" and "on a phone the same places…" |
| Filter assignments and open results | `teacher-courses`, "assignments can be filtered…" |
| Open a report from the marks grid, export marks, remove a student | `teacher-courses`, "students can be searched, exported and removed…" |
| Invite, and approve a join request | `teacher-create`, "a course without students…" |
| Give a retake | `teacher-retake`, both tests |
| Change a mark | `teacher-report`, "opens a report from Class Results…" |
| Read and search the full transcript | `teacher-report`, "the full transcript is always on the page…" |
| Create an assignment, and a PDF error | `teacher-create`, "creates an assignment…" and "shows the scanned PDF error…" |
| Student sees what is next, and no marks | `student-courses`, "home shows the whole term…" and "no student page shows a mark" |
| Check sound and microphone, then start | `student-interview`, "student starts in an open window…" and "a blocked microphone is explained…" |
| Speak, get a follow-up, finish | `hands-free-interview`, first test; `student-interview`, "student starts in an open window…" |
| Reconnect, rejoin, leave | `student-interview`, "student reconnects…" and "reloading in the middle…" |
| Join a course by link | `student-courses`, "a pasted invite link…" |
| Accessibility, width, long and Urdu text | `a11y`, `layout` |

## Left as it was

- The old, unrouted pages (`Home`, `Interview`, `Profile`, `Result`, `Dashboard`) and their helpers are protected and unchanged.
- Specs 98 and 99 are still blocked on recordings of people, a real interview and the reply time.
