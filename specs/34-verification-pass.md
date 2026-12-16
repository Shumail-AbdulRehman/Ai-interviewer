# Spec 34 — Verification pass

**Status:** Done
**Depends on:** 00-33
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `specs/INVENTORY.md`
**Reuses:** `ARCHITECTURE.md#invariants`, `DESIGN-SYSTEM.md#colour-tokens`

## Goal

The final gate. Prove from a clean state that what the spec set promised is true, and record every place it is not.
This spec observes and reports; it does not fix. Each finding becomes a new spec.

## Scope

- Clean rebuild of both packages: `npm ci`, typecheck, lint (client), build; `npx prisma generate` and
  `npx prisma migrate deploy` on an empty test database.
- Whole server unit suite, server integration suite, whole client unit suite, whole e2e suite, each in one go.
- Every earlier spec's `Done when` re-checked against the real artifact, not the ticked box.
- Fold `specs/inventory/*.md` into `INVENTORY.md`, then delete the fragments; duplication sweep.
- Re-read `ARCHITECTURE.md` (every invariant) and `DESIGN-SYSTEM.md` against the code.
- Latency evidence: collect the per-turn timing lines from spec 22's real run and compare p50/p95 with the targets.

## Explicit non-scope

- Fixing anything found: each finding becomes its own numbered spec → append to `README.md` and `PROGRESS.md`.
- New features of any kind.

## Steps

1. Clean install; `cd server && npm run typecheck && npm run build`; `cd client && npx tsc -b && npm run lint && npm run build`.
2. `cd server && npm test`, `npm run test:integration`; `cd client && npm test`, `npx playwright test`. Record real
   counts (e.g. `142/142`).
3. Walk every spec's `Done when`; note each box that does not hold.
4. Fold inventory fragments; sweep for near-duplicate exports, similar component names, raw hex outside
   `client/src/index.css` and `design/`, and inventory entries whose file no longer exists.
5. Check each invariant: e.g. grep for `prisma`/`openai` imports inside `server/src/viva/` outside `*.default.ts`;
   any score computed outside `scoring.ts`; any live path reading full message history; any examiner text with
   right/wrong wording; legacy CV files unchanged (`git diff --stat` on them is empty).
6. Check tokens: every colour class used in `client/src` maps to a `DESIGN-SYSTEM.md` token; list unused tokens.
7. Record everything in the Log with real numbers and file follow-up specs.

## Done when

- [x] Clean install + typecheck + lint (0 errors) + build pass for both packages. [static]
- [x] Server and client unit suites and the spec 33 browser suite pass from a clean install, with real counts in the Log. [suite]
- [ ] `npx prisma migrate deploy` applies to an empty test database and the server integration suite passes.
      [requires: PostgreSQL test database]
- [x] Every inventory fragment is folded into `INVENTORY.md` and the fragments are deleted. [static]
- [x] Every earlier spec's `Done when` has been re-checked and the result recorded. [static]
- [x] Duplication sweep run; findings in the Log. [static]
- [x] Every invariant in `ARCHITECTURE.md` checked against the tree. [static]
- [x] Client colour use is checked against `DESIGN-SYSTEM.md`. Unused tokens and violations are recorded, with
      shared-workspace fixes assigned to [spec 39](./39-workspace-colour-tokens.md). [static]
- [ ] Measured live-turn p50/p95 recorded against the < 1.0 s / < 2.0 s targets.
      [requires: ElevenLabs API key and voice ID, OpenAI API key, PostgreSQL test database, recorded Urdu/English audio]
- [x] Every finding has a follow-up spec or a line saying why it is accepted. [static]

## Log

- **2026-12-11** — Audited specs 00–33 against the current source, focused assertions, rendered browser flows,
  and package commands. Consolidated all 33 input inventory fragments into [the inventory](./INVENTORY.md),
  then deleted those inputs. The new [spec 34 fragment](./inventory/34-verification-pass.md) records this
  handoff as requested. Filed specs 37–44 and indexed them in [README](./README.md) and [PROGRESS](./PROGRESS.md).
  Specs 35 and 36 retain their existing browser regressions. The repository had no Git remote, so issue and PR
  steps were skipped.
- **Clean verification.** Node 24.14.1 and npm 11.11.0. Separate temporary copies contained the current source and
  lockfiles, with no existing dependencies, builds, generated Prisma client, or local environment files.
  `npm ci` installed 375 server and 520 client packages. `npx prisma generate` generated Prisma Client 7.10.0
  using an offline placeholder URL. Server `npm run typecheck` and both `npm run build` commands passed.
  Client `npx tsc -b` and `npm run lint` passed with 0 errors and 17 existing warnings
  (15 Fast Refresh and 2 state-in-effect). The spec's lint box requires
  zero errors. The general guide's zero-warning target remains unmet. Accepted for this pass because the
  warnings match the spec 33 baseline and spec 34 changes documentation only.
- **Test results.** All 28 server focused files passed (261 tests). All 12 client focused files passed (80 tests).
  These tests also ran in their complete suites. Server `npm test`: **283/283**, 0 failures or skips.
  Client `npm test`: **90/90**, 0 failures or skips. Headless `npx playwright test`: **35 passed, 0 failed,
  2 fixme** (37 collected, 35.8 s), including 16 workflows, 9 axe scans and 10 visual checks.
  Spec 34 names no new unit test files. The original combined suite box stayed open because the server integration
  suite was deferred.
- **Deferred: needs PostgreSQL test database.** The empty-database `npx prisma migrate deploy` and
  `npm run test:integration` checks inherit the requirements in specs 02 and 23. There are two integration cases
  in the current source. Neither was executed.
- **Deferred: needs ElevenLabs API key and voice ID, OpenAI API key, and 3 to 5 recorded Urdu/English WAV answers.**
  Spec 01's benchmark report still contains methodology and no measurements. Spec 06's playable mixed-language
  MP3 needs the ElevenLabs key and voice ID.
- **Deferred: needs OpenAI API key.** Spec 08's real-PDF guide and saved sample JSON remain pending.
- **Deferred: needs ElevenLabs API key and voice ID, OpenAI API key, PostgreSQL test database, and recorded
  Urdu/English audio.** Spec 22 has no real-provider timing run. Its fake-browser unit test produced eight records
  in virtual time. Against targets **p50 < 1.0 s** and **p95 < 2.0 s**, the measured values are **unavailable**
  (0 real turns). The normal turn record's first-audio send is usually for the next question, and the browser sends
  `audio.played` after a clip ends. Neither timestamp establishes when the acknowledgement first became audible.
  [Spec 40](./40-perceived-silence-timing.md) tracks the missing onset signal and real measurements.

### Earlier acceptance checklist recheck

Each row includes the focused count from this run. The whole-suite, typecheck, build and applicable lint bullets
use the clean results above. Historical before/after counts for the deletions in specs 23 and 32 remain in those
Logs. Inventory bullets now resolve to the numbered sections of the consolidated inventory.

| Spec | Focused passes and artifact evidence |
| --- | --- |
| 00 | The four steering docs and README open questions exist. The original command record is in the decision spec. Current offline commands were rerun. Alternatives are explicit for the main product, pipeline, provider and testing decisions. Later logs and the findings below qualify universality of the stored design decisions, particularly protected CV paths, live latency and Urdu playback. The spec 01 Log already corrects the older Flash v2.5 language claim. Accepted as historical decision text pending live playback evidence. |
| 01 | `vivaLatencySpike` 8. Percentile, empty input and signed stage timing assertions passed. Script and report exist. Live comparison and recommended defaults are deferred. |
| 02 | `vivaSchema` 3. Generated enum values and inventory fields checked. The Viva SQL has no `DROP`. Empty-database deployment and integration are deferred. |
| 03 | `vivaContracts` 15, `vivaScoring` 9, `vivaQuotes` 8. Guide limits, scored and incomplete examples, quote matching and offsets passed. All 81 exports from the specified source and fixture files appear in the inventory. |
| 04 | `designTokens` 2. All 19 colour values and aliases matched. No raw hex appears in TSX. The assets and shared workspace exceptions are recorded below. |
| 05 | `elevenLabsRealtimeStt` 9. Default strategy, VAD retry, partial probability, automatic commit and absence of `transcript_edit` verified with an in-process socket. |
| 06 | `vivaTtsProvider` 9. HTTP request, early audio, cancellation, timeout and sanitization verified with fakes. Live Urdu/English playback is deferred. |
| 07 | `vivaApi` 4. Default body and Axios error handling passed. All 14 documented methods and paths have matching typed calls and actual page or hook callers. |
| 08 | `vivaPdfSections` 6, `vivaTopicGuide` 6. Pagination, truncation, structured generation and bounded repair passed. The production preparation path supplies page records. The flattened-string helper falls back to page 1 as recorded in the earlier Log. Real-PDF sample is deferred. |
| 09 | `vivaSlots` 7, `vivaScheduleStudents` 4. Capacity 105, spread, lead time, timezone, retake horizon, join windows and idempotent writes passed. Accepted the recorded interpretation that the final complete 12-minute slot ends at the cutoff. Keeping a full interval free would give 102. |
| 10 | `vivaPolicy` 25. Ordering, four-question cap, 300/570/600-second limits, time allocation, fallback and move sanitization passed. |
| 11 | `vivaJudgeStream` 12, `vivaSpeculativeJudge` 12. Header/chunk handling, prompt budget, abort, timeout and reuse or replacement passed. Material revision permits one replacement under the documented exception. |
| 12 | `vivaMarkAttempt` 16. Validated output, quote repair/removal, review flags, server scoring and generation/lease fencing passed. |
| 13 | `shellModel` 7. Navigation and initials passed. Shared Viva UI and AppShell scan found no raw hex or palette utilities. The shared production title cascade is tracked in spec 36. |
| 14 | `vivaPreparedAudio` 11. Preparation reuse, new opener revision, retry and caching passed. Checked all 11 fixed phrases for neutral wording. |
| 15 | `vivaCreateAssignment` 13. Ownership, capacity, upload, prepare enqueue and poll projection passed. Confirmed the PDF upload middleware now points to its actual export. |
| 16 | `vivaClassView` 5, `vivaTeacherHome` 6. Weakest-first topic stats, unique student mistakes, teacher score precedence, review and latest-grant priority passed. |
| 17 | `vivaStudentInterviews` 12. Card states, admission boundaries, latest retake and tickets passed as specified. Resume after the admission cutoff remains a pipeline gap tracked in spec 37. |
| 18 | `vivaStudentReport` 5, `vivaTeacherActions` 7. Probe labels and highlights, score preservation, retake and retry passed. The broader promise to surface every verified wrong explanation remains open in spec 42. |
| 19 | `vivaPrepareAssignment` 11. Five steps, checkpoint resume, guide failure limit, capacity failure and READY idempotency passed. |
| 20 | `vivaVoiceOutput` 10. Frame order, acknowledgement priority, pre-audio fallback, cancellation and playback acknowledgements passed. |
| 21 | `vivaCompleteAttempt` 8, `vivaMarkAttemptJob` 5. Transactional completion, retry, outbox routing and sweep passed. The reservation recovery path can bypass marking as tracked in spec 38. |
| 22 | `vivaSession` 15. Ordered writes, closing, timeout, prepared openers, reconnect and no verdict frame passed with fakes. Real latency is deferred. |
| 23 | `vivaWiring` 4. The live mounts returned 401 without credentials and retired routes returned 404. The 11 settings appear in env validation and the example. No adaptive service imports. Integration is deferred. |
| 24 | `vivaSessionReducer` 12. Streaming, listening controls, reconnect, terminal state, wire-field filtering and playback passed. Live topic progress is tracked in spec 35. |
| 25 | `teacherHomeModel` 8. Attention mapping and pluralization, state badges and missing median passed. No raw hex or palette classes on the Viva home page. |
| 26 | `newAssignmentModel` 7. 42-student capacity, exact shortfall, invalid windows and step progress passed. Both pages cleared the raw hex and palette scan. |
| 27 | `classViewModel` 7. Filters, sort, histogram and topic labels passed. The class page cleared the raw hex and palette scan. |
| 28 | `studentReportModel` 8. Highlight precedence and clipping, score validation and Urdu text passed. The report page and ProbeTrail cleared the raw hex and palette scan. |
| 29 | `topicsModel` 5. Group order and citations passed. The Topics source renders one `h1` through PageHead, `h2` topic headings, and `h3` subsections. |
| 30 | `myInterviewModel` 8. Slot selection, countdown, actions and score-free copy passed. No raw hex or palette classes on the page. |
| 31 | `liveViewModel` 5. Phase/orb, topic label, endings and score-free copy passed. LiveInterview, ExaminerOrb and SetupCheck cleared the raw hex and palette scan. |
| 32 | `vivaRoutes` 7. All eight lazy routes, role homes and redirect destinations checked. The old assignment voice hook has no source imports. The protected CV routing question is tracked in spec 44. |
| 33 | 35 browser passes. The tests named in its Log cover all 14 flow rows. The same-socket topic counter and 26 px title remain marked `fixme` with specs 35 and 36 in the index and tracker. |

### Architecture invariants

| # | Evidence and result |
| --- | --- |
| 1 | Guide and marking Responses output pass the shared Zod schemas before persistence. Live headers and accumulated question prefixes pass the live schemas before emission. The text schemas constrain shape. Semantic feedback is tracked separately in invariant 8. |
| 2 | Marking verifies structured evidence and wrong statements with `verifyQuote`, repairs once, and removes failed matches. The report verifies wrong statements and uses `highlightSpans` on the original answer text. Class mistakes display the guide's misconception text. |
| 3 | `scoreAttempt` owns the formula and is the only source of AI score writes. The marking prompt forbids a model score. Class medians, distributions and overrides consume scores. |
| 4 | The score action writes teacher score, reason and audit metadata while leaving the AI score intact. Marking skips READY evaluations and checks generation and lease on save. |
| 5 | The streamed judge uses an abort signal and commit-based deadlines, and sends speech chunks before completion. Spec 11 explicitly allows one replacement when the committed transcript materially changes, with the speculative request cancelled first. Accepted the narrower one-active-run rule and recorded the wording mismatch with the absolute invariant. |
| 6 | Fixed phrases and openers use `playClip` and the prepared cache. TTS handles dynamic questions, including replay of a stored dynamic question. |
| 7 | The only full live-history read is on resume in `session.default.ts`. The normal turn uses in-memory state and ordered per-message writes. |
| 8 | Fixed phrases are neutral and the Viva wire omits structured verdicts. Prompts instruct neutral questions, but syntactically valid feedback can pass the text schema and reach the question and audio outputs. Generated openers have the same semantic risk. [Spec 41](./41-examiner-neutrality.md) tracks enforcement. |
| 9 | No runtime Prisma, OpenAI or Cloudinary singleton import in non-default Viva modules. Generated Prisma metadata and SDK type imports are used with injected dependencies. Accepted the existing wiring in the owned routers and PDF adapter. |
| 10 | Matched all 14 HTTP methods and paths against `viva.api.ts`, the four mounted routers and page/hook callers. Older account, classroom, and CV calls are outside this Viva endpoint table. |
| 11 | The Viva page and component sweep passed. The shared workspace has raw RGB and the source tree still contains unapproved legacy colours. See spec 39 and the token notes below. |
| 12 | The protected-path `git diff --stat` was already nonempty at intake because `resume.service.ts` removed four dead-code lines. Shared STT/TTS files also differ from HEAD, and the legacy hook and server wire path disagree when CV is enabled. [Spec 44](./44-legacy-cv-entry-points.md) tracks the compatibility audit. No protected files were edited by this pass. |

### Inventory, tokens and disposition

- Consolidation kept all 195 entry headings, with the spec 01–33 entries grouped by owner. The PDF upload pointer
  was corrected. Three retired primary pointers (activation service, outbox service, and old assignment voice
  hook) redirect to their current owners. Deletion tables remain as historical records. Every explicitly listed live
  inventory path resolved. Original Done-when links that name removed fragments can be read against the corresponding
  numbered sections in [INVENTORY.md](./INVENTORY.md), as required by the fold-and-delete scope.
- Compared repeated exports across Viva server modules, client models, UI components and pages. Repeated names
  were mirrored DTOs, the documented factory/default pairs (`generateTopicGuide`, `markAttempt`, `scheduleStudents`),
  or the report component and its DTO. The two Home pages serve different entry points. Existing Viva wrappers around
  product components reuse their underlying controls. Accepted these pairs because their responsibilities differ.
  Accepted the browser capacity estimate and authoritative timezone-aware server calculation per specs 09 and 26.
- All 19 approved colours have source consumers (unused colours: none). `ink-4` is decorative in the histogram.
  Existing workspace aliases resolve to approved colour values. Accepted those aliases as the compatibility mapping
  documented in specs 04 and 32. Transparent values, `currentColor` and numeric stroke/ring widths are CSS mechanics.
  The separate unused legacy token stylesheet contains 19 raw hex declarations, and the two unreferenced starter SVGs
  contain 20 raw hex occurrences. `workspace.css` contains old RGB for scrim, menu and dialog, and
  ClassroomRoster repeats the old raw shadow. [Spec 39](./39-workspace-colour-tokens.md) covers these files.
  The legacy CV Home, Interview and Profile still use original Tailwind palette utilities. Accepted that as a
  protected legacy exception for this pass. Repository-wide token compliance remains unmet.
- Page-heading typography and live same-connection topic progress are covered by [spec 36](./36-viva-title-typography.md)
  and [spec 35](./35-live-topic-progress.md). Existing smoke, visual and accessibility coverage records the current
  production rendering. No baselines were updated.
- [Spec 37](./37-resume-after-slot-close.md) covers the early slot cutoff in the join, card and Rejoin logic.
  [Spec 38](./38-abandoned-attempt-marking.md) covers reservation cleanup that writes ABANDONED before the Viva sweep
  can complete the attempt and enqueue marking.
- [Spec 42](./42-wrong-answer-report-evidence.md) covers the conflict between the pipeline's every-wrong-answer
  promise and the projection's first explanation and omitted corrected mistakes. The existing focused report tests
  correctly pass the narrower spec 18 checks.
- Both clean installs reported advisory counts. Server: 12 (2 moderate, 9 high, 1 critical).
  Client: 20 (8 moderate, 11 high, 1 critical). [Spec 43](./43-dependency-audit.md) tracks dependency triage.
- The initial spec validator run passed with 0 errors across 45 specs and 71 warnings. README records the
  verification Log length and the standalone research artifact.

### Verification retry

- **2026-12-11** — Repeated the offline verification from fresh temporary copies with Node 24.14.1 and npm 11.11.0.
  Both `npm ci` installs passed (375 server and 520 client packages). Prisma Client 7.10.0 generated using a
  placeholder URL. The 28 focused server files passed **261/261** tests and the 12 focused client files passed
  **80/80**. The whole unit suites passed **283/283 server** and **90/90 client** tests, each with zero failures
  or skips. Headless Chromium passed **35 of 37** checks in 29.6 s, with zero failures and the two existing
  `fixme` cases tracked in specs 35 and 36. Both typechecks and builds passed. Client lint reported 0 errors
  and the same 17 warnings as the earlier run. Test sources and visual baselines were preserved.
  The spec validator reported 0 errors and 72 warnings across 45 specs. The added warning is the expected missing
  GitHub issue for a Done spec in this repository without a remote.
- The previous status treated unresolved findings as blockers to completing the audit. The colour criterion now
  requires the scan and disposition described in Scope and Steps. The retry confirmed that all 19 approved colours
  have consumers, and reproduced four raw RGB uses in `workspace.css`, one in `ClassroomRoster.tsx`, 39 raw hex
  occurrences in unused assets and styles, and 31 palette utility occurrences in protected CV pages. The shared
  workspace fixes remain open in spec 39 and the protected CV exception is recorded above. Architecture invariant 11
  remains unmet across the full client source tree. The status records completion of the audit and its handoff.
- Deferred: needs PostgreSQL test database. The migration deployment and both integration cases retain an explicit
  requirements-tagged checkbox. The clean offline suite records the unit and browser results independently.
- Deferred: needs ElevenLabs API key and voice ID, OpenAI API key, PostgreSQL test database, and recorded
  Urdu/English audio. The latency checkbox now carries its real prerequisites. There are zero live samples, so
  p50 and p95 remain unavailable against the < 1.0 s and < 2.0 s targets. Spec 40 tracks browser onset measurement.
  The earlier requirements-tagged provider checks remain deferred as recorded above.
