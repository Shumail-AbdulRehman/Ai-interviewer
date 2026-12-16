# Round-4 acceptance verification

The clean test and build gates pass. The source sweep still finds slot-only guidance in the Live error fallback and retired color names in shared client components. The combined sweep criterion remains open.

## Clean verification on 2026-12-13

Ran both lockfiles through `npm ci` with Node 24.14.1 and npm 11.11.0 in an isolated copy of the working tree. The copy excluded existing dependencies, generated Prisma code, build output, and local environment files. Prisma generation used a loopback placeholder URL. The client used fixture auth settings.

| Gate | Server | Client |
| --- | --- | --- |
| Lockfile install | 370 packages | 455 packages |
| Focused round-4 unit tests | 75 passed | 121 passed |
| Full unit suite | 519 passed | 184 passed |
| Typecheck | `npm run typecheck` passed | `npx --no-install tsc -b` passed |
| Lint | No server lint script | `npm run lint` passed with 0 errors and 15 existing warnings |
| Build | `npm run build` passed, including Prisma Client 7.10.1 generation | `npm run build` passed with Vite's chunk-size advisory |

Both focused runs and both full unit suites had zero failures or skips. Spec 77 names no new unit cases. The focused runs reuse the server tests for grants, retakes, teacher reads and student admission and the client contract, token and screen tests.

The fixture-backed Chromium suite passed 59 checks with zero failures or skips. It ran 22 workflow tests, 20 axe scans with zero serious or critical violations, 16 screenshot comparisons, and one responsive title check. Snapshot updates were disabled. The screenshot results compare the current app to the checked-in baselines. The comparison to the design references is recorded in spec 76. [Browser workflow and visual review](../../specs/76-round4-browser-flows-and-baselines.md#log)

Two additional Chromium probes in the temporary copy reproduced the stale slot advice after a mocked 409 on a slotless join and measured the second metric cell's desktop separator at 0 px on Topics and 1 px on Class Results. These are observations of the reported defects.

## Specs 60–76

Rechecked 65 acceptance items against the current implementation, test assertions, and browser fixtures. Each package's suite, typecheck, lint where applicable, and build checks share the results from this pass. The table covers the remaining acceptance items. The audited checklists contain no requirements-tagged items.

| Spec | Evidence |
| --- | --- |
| [60 · Open-window grants](../../specs/60-open-window-grants.md) | `vivaCreateAssignment` accepts a future deadline, rejects an elapsed deadline, and ignores legacy scheduling fields. `openWindowGrants`, `vivaScheduleStudents`, and `vivaPrepareAssignment` cover one slotless grant per participant, atomic publication, repeat publication, late enrollment, and preservation of existing slots. |
| [61 · Retake API](../../specs/61-retake-api.md) | `retakes` covers three immediate grants, renewal in place, both skip reasons, ownership and role checks, deadline and note validation, and a 404 from the retired route. |
| [62 · Teacher reads](../../specs/62-teacher-read-models-open-window.md) | `classViewOpenWindow` covers all eight statuses, shared deadline and progress fields, grouped missed-deadline attention, and the latest ready attempt driving results. `vivaTeacherActions` verifies earlier marks and links through the report route. |
| [63 · Student access](../../specs/63-student-window-and-join.md) | `studentWindow` checks original and retake cards, HTTP reservation, and socket activation through the last eligible millisecond, plus rejection at the cutoff, legacy slots, and resume. |
| [64 · Client contract](../../specs/64-client-contract-open-window.md) | `openWindowContract` verifies the exact create and bulk-retake payloads and both outcome lists. The client scan found no retired endpoint or daily-hour fields. |
| [65 · Tokens and motion](../../specs/65-tokens-fonts-and-motion.md) | `designTokensRound4` checks the palette values, compiled fonts, and reduced motion. The scoped utility scan passes with the spec's protected CV exception. The wider scan below finds old variant names. |
| [66 · Shared primitives](../../specs/66-ui-primitives-round4.md) | `uiPrimitivesRound4` covers the order and counts of verdict squares, eleven histogram bins and the median, eight text statuses, and Button, Notice and VerdictMark variants. |
| [67 · Shell](../../specs/67-app-shell-round4.md) | `appShellRound4` checks Open and Finished grouping, status lines, progress proportions, and the current assignment across nested destinations. |
| [68 · Teacher Home](../../specs/68-teacher-home-round4.md) | `teacherHomeRound4` and `teacherHomeModel` cover attention tone, text, links, and assignment deadline, progress and status. The browser flow checks that Give retake lands on the filtered roster. |
| [69 · Creation and preparation](../../specs/69-new-assignment-round4.md) | `newAssignmentRound4` covers the title, PDF and deadline, past-deadline rejection, and done, current and waiting states. The browser workflow verifies the exact HTTP body, PDF upload, and preparation through publication. |
| [70 · Class results and retakes](../../specs/70-class-results-and-retakes.md) | `classSummary` and its render cases cover the weakest topic and both fallbacks, all statuses, the Not taken filter, the two-student request, and listed skip reasons. The browser mock changes the status of a selected student to in interview before submission and checks the skipped outcome. |
| [71 · Student report](../../specs/71-student-report-round4.md) | `studentReportModel` loads render cases for the breaking step, wrong and right word styles, earlier links, and opening, saving and closing the mark editor. The browser flow verifies the examiner mark remains visible. |
| [72 · Topics](../../specs/72-topics-round4.md) | `topicsModel` loads render cases for each topic's source, both judging lists and the first question. Topics uses the shared MetricStrip. The missing visual rules are tracked below. |
| [73 · My interviews](../../specs/73-my-interview-round4.md) | `myInterviewModel` loads render cases for all six window states and their actions, time-left thresholds and the legacy slot fallback. Browser fixtures also cover an open window, a retake after the deadline, and setup handoff. |
| [74 · Live interview](../../specs/74-live-interview-round4.md) | `liveViewModel` loads render cases for the three speaking states and the final-minute cue. The browser workflow exercises the same-connection topic progress frame. Live error copy is tracked below. |
| [75 · Account and classroom pages](../../specs/75-other-pages-round4.md) | `otherPagesRound4` checks the routed pages and the invite control with shared UI and token styling. Source inspection found no inline hex in these pages. Profile is a protected legacy CV page. |
| [76 · Browser flows and baselines](../../specs/76-round4-browser-flows-and-baselines.md) | The mock suite contains every listed workflow and the accessibility scans. Its fixture changes extend existing helpers and are exercised by the workflows. All 16 baselines are accounted for by screen and width in the visual review in the [spec Log](../../specs/76-round4-browser-flows-and-baselines.md#log). The search for `test.fixme`, `test.skip`, and “re-enable in spec” in `client/e2e/` returned no matches. |

## Source sweep

| Check | Result |
| --- | --- |
| Raw hex outside `client/src/index.css` | Zero matches for CSS hex lengths 3, 4, 6 and 8 across `client/src`. |
| Round-3 color utilities and old names | Spec 65's utility scan found five lines, three in the protected CV Interview page and two in the protected CV Profile page. The extended name scan found two compatibility aliases in Viva UI components. [Button](../../client/src/components/viva/ui/Button.tsx#L17) accepts `blue` and maps it to primary. [Notice](../../client/src/components/viva/ui/Notice.tsx#L14) accepts `blue` and `red` and maps them to forest and clay. There are no in-tree callers using these aliases. A separate Chakra color value, `blue.solid`, survives in the [unrouted Toaster](../../client/src/components/ui/toaster.tsx#L24). |
| Slot-only labels and controls | No daily-hours label, daily-hour field, or new-slot endpoint in the client, and no slot column or slot action in teacher results. The two “Your slot is” strings in [My interviews](../../client/src/pages/student/MyInterview.tsx#L68) are guarded by `slotStartsAt` and preserve the existing-grant display required by specs 59, 63 and 73. The [Live error fallback](../../client/src/pages/student/LiveInterview.tsx#L147) advises checking “your slot” for every non-microphone error, including a failed join on a deadline-only assignment. “Create and schedule” matches the approved [creation reference](../../design/v3/create.html#L30), and the form submits only the deadline and title plus the separate PDF upload. |
| Duplicate shared components | Reviewed component definitions and page call sites against the Viva UI barrel. The chart, histogram, progress tick, status and score displays use the shared components. Report headings, Home assignment status markers, and the report's explanatory trail supply feature-specific data and markup. No second in-use implementation with the same responsibility as a shared primitive was identified. |

## Numbered follow-ups

**78. Use deadline-aware live error copy.** Replace the generic slot advice with copy that applies to both window and legacy admissions. Add a render regression for a rejected deadline-window join and preserve the microphone-specific guidance and the legacy slot display on My interviews.

**79. Finish retiring round-3 color names.** Remove the unused `blue` and `red` aliases from the Viva Button and Notice contracts and resolve the unrouted Toaster's Chakra color value. Extend the scoped source check to cover retired variant names alongside utility names. Keep the protected CV exception from spec 65.

**80. Restore shared metric-strip rules.** Spec 76's Topics review records missing vertical separators. Class Results applies its own utility overrides for the same shared cells. Make the shared MetricStrip rules survive the production CSS cascade and verify computed borders and spacing for Topics and Class Results at both fixture widths.

**81. Measure class-scale interview concurrency.** Spec 59 leaves simultaneous interview capacity open. The server currently has a transport guard of four active WebSockets per IP and 200 per process, plus a 12-upgrades-per-minute per-IP limiter. Measure a class starting together, including students who share a public IP, and record actual admission, timeout, and speech-provider behavior before proposing an interview capacity limit. Deferred: needs representative class load, a PostgreSQL test database, and real OpenAI and ElevenLabs credentials. [Transport guard](../../server/src/middlewares/operational.middleware.ts) · [Spec 59](../../specs/59-redesign-and-open-window-decisions.md#explicit-non-scope)

**82. Document the current round-4 contracts.** The HTTP and data-model sections of Architecture still describe the daily-hour create request, per-student slot grants and the retired new-slot route. The pipeline planning draft also describes creating a slot per student. Update those descriptions to match specs 59–64, including the exact deadline, bulk retakes, legacy grant support, and how the counted attempt is selected. [Architecture](../../specs/ARCHITECTURE.md#http-api-contract) · [Pipeline planning](../planning/pipeline-design.md)
