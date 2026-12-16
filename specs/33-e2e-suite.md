# Spec 33 — End-to-end suite

**Status:** Done
**Depends on:** 01-32
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/playwright.config.ts`, `client/e2e/`, `specs/inventory/33-e2e-suite.md`
**Reuses:** `ARCHITECTURE.md#test-data-strategy`, `ARCHITECTURE.md#live-socket-protocol`, `INVENTORY.md#e2e-workspace-fixture`, `design/v3/`

## Goal

The only spec that writes or runs end-to-end tests. Rebuild the existing Playwright suite for the new screens and prove
every user flow once, in a real browser, against the built client with mocked HTTP and a mocked interview socket.

## Scope

- Harness already installed (`@playwright/test`, `@axe-core/playwright`, config with Chromium at
  `/usr/bin/google-chrome`, dev server on 127.0.0.1:4173). Extend the config: launch args
  `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`, screenshot on failure. Add a `test:e2e` script
  (`playwright test`) to `client/package.json` (owned by spec 04, an ancestor; record the edit in the Log).
- Rewrite `e2e/fixtures/workspace.ts` for the new endpoints: one mock table keyed by method + path returning DTOs from
  `client/src/lib/vivaTypes.ts`, reusing the existing Supabase session injection; a `mockVivaSocket(page, script)`
  helper using `page.routeWebSocket('**/ws/interview', …)` that answers `hello` with `ready`, plays a scripted sequence
  (`state`, `question` chunks, `audio.start` + a short silent MP3 fixture + `audio.end`, `caption`, `ended`) and records
  client frames (`answer.done`, `audio.played`, `leave`) for assertions.
- Replace the old `workflows.spec.ts`, `visual.spec.ts`, `accessibility.spec.ts` and their snapshots/artifacts with new
  files per area: `teacher-create.spec.ts`, `teacher-results.spec.ts`, `teacher-report.spec.ts`,
  `student-interview.spec.ts`, `a11y.spec.ts`, `visual.spec.ts` (baselines at 1440 and 390 for home, class view,
  report, my-interview, live).

### Flow table — the coverage contract

| Flow | Built by | Proves |
| --- | --- | --- |
| Teacher creates an assignment, uploads a PDF, watches preparation reach "Published" | 15, 19, 26, 32 | the form posts create → pdf → prepare; steps advance; ready notice links to the class view |
| Scanned PDF and not-enough-time errors | 15, 26 | the field-level messages from `PDF_NO_TEXT` and `NOT_ENOUGH_TIME` show with numbers |
| Preparation fails and the teacher retries | 19, 26 | red notice with the safe message; "Try again" POSTs prepare |
| Home shows attention items; "Give new slots" for missed students | 16, 18, 25 | new-slot is called per missed student and the item disappears after refetch |
| Class view: topics weakest first, filters, open a report | 16, 27 | topic order and counts match the mock; "Below 5" filter; row click opens the report URL |
| Report: probe trail with wrong words highlighted, correct idea shown | 18, 28 | highlights render as marked text; "Understanding broke here" on the right step |
| Teacher changes a score with a reason | 18, 28 | POST score body; header shows the new score and "AI score 6.5, changed by you" after reload |
| Flagged report marked as checked; marking failed → retry | 18, 21, 28 | resolve and mark/retry endpoints called; notices update |
| Topics page lists topics with sources | 16, 29 | core topics first, source labels, opening question |
| Student sees the next interview; Join disabled before the window, enabled inside | 17, 30 | button state from the clock (Playwright clock API) |
| Student completes a live interview | 22, 24, 31 | setup check passes with the fake mic; question text streams in; "Your turn" ring; Done answering sends `answer.done`; `audio.played` sent per item; "Topic 2 of 5" updates; ended screen text; no correctness wording anywhere |
| Live reconnect and leave | 22, 24, 31 | socket drop shows reconnecting, a new join + hello resumes; Leave confirm sends `leave` and shows the finished screen |
| Old URLs redirect | 32 | old teacher and student paths land on the new pages |
| Accessibility | 13, 25–31 | axe finds no serious/critical violations on every page above |

## Explicit non-scope

- Fixing application code → spec 34 lists it; each app bug becomes a new numbered fix spec appended to `README.md`
  and `PROGRESS.md`, and the test is marked `fixme` with that number.
- Unit tests (each spec owns its own). Real AI/speech providers (covered by `[requires]` runs in specs 01, 22).
- Clean-install verification and the duplication sweep → spec 34.

## Reuse first

- The existing Supabase session injection in `workspace.ts`; DTO types from spec 07; topic guide/marking shapes
  matching `server/tests/vivaFixtures.ts` (copy the data, not the import).

## Steps

1. Config + one trivial test that loads `/teacher` with mocks; get it green.
2. Fixture rewrite and the socket mock helper.
3. One file per area covering every flow row; role/text locators, web-first assertions, no sleeps.
4. Visual baselines; axe checks.
5. Run headless; classify failures; record counts, fix specs and runtime in the Log.

## Done when

- [x] `cd client && npx playwright test` passes headless with 0 failures (excluding `fixme` tests that name a fix
      spec); the real count is in the Log. [e2e]
- [x] Every row of the flow table has at least one test, named in the Log. [static]
- [x] Every app bug found has a numbered fix spec in `README.md` and `PROGRESS.md`. [static]
- [x] `npx tsc -b` and `npm run lint` pass with 0 errors and no new warnings. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Rebuilt the Viva Playwright suite with a per-test HTTP mock table typed against the client DTOs,
  the existing Supabase session injection, and a scripted WebSocket that records client frames. Chromium used its fake
  microphone and decoded a generated silent MP3 through the real playback path. The create flow uploaded a readable
  five-page fixture PDF. Added 10 Linux Chromium baselines for home, class, report, My interviews and the active live
  screen at 1440 px and 390 px. Removed the retired workflow, accessibility cases, baselines and duplicate artifacts.
- **Verification.** `cd client && npx playwright test` passed headless in **28.3 s**, with **35 passed, 0 failed,
  2 fixme**. The passes include 16 workflow checks, 9 axe checks with no serious or critical violations, and 10 screenshot
  comparisons. The full client unit suite passed **90 tests**, with zero failures or skips. No focused unit tests were
  required by this spec. `npx tsc -b`, a separate strict typecheck for the Playwright config and E2E sources,
  `npm run lint` and `npm run build` all passed. Lint had zero errors and the same 17 baseline diagnostics.
- **Harness decisions.** The Goal calls for the built client, so the harness serves an isolated production build with
  Vite preview on 127.0.0.1:4173. The Scope describes the old dev server. The build uses fixture-only auth and same-origin
  API settings. Tests block external HTTP requests and handle the interview with a Playwright WebSocket route.
  The explicitly allowed edit to the spec 04-owned `client/package.json` adds `test:e2e` and points the existing
  `test:workflow` and `test:a11y` shortcuts to their replacement files. The scoped visual baselines capture the
  current rendered app. Failure screenshots and traces go to the temporary test output directory.
- **App findings.** The next topic opens on the same socket while the counter remains at Topic 1 because topic
  position arrives only in the join or resume handshake. The same-connection regression is `fixme` under
  [spec 35](./35-live-topic-progress.md). Reconnect restores Topic 2 in the passing workflow. The production CSS
  cascade renders the teacher home title at 14 px against the 26 px design token. The heading regression is `fixme`
  under [spec 36](./36-viva-title-typography.md). Both failures were reproduced in headless Chromium before their
  tests were marked `fixme`.
- **Deferrals.** This spec has no requirements-tagged checks. The suite used mocked services throughout.
  GitHub issue and PR steps were skipped because the repository has no remote.

| Flow | Playwright test |
| --- | --- |
| Create, upload and publish | `creates, uploads and prepares an assignment through publication` |
| PDF and capacity errors | `shows the scanned PDF error beside the upload`, `shows the server capacity shortfall beside the last interview day` |
| Preparation retry | `retries a failed preparation and reaches publication` |
| Missed slots from Home | `teacher gives new slots to each missed student and the home refetch clears the item` |
| Class topics, filters and report navigation | `class shows weakest topics and counts, filters Below 5 and opens a report` |
| Highlighted answers and correct idea | `report marks the wrong words and identifies the probe where understanding broke` |
| Score override | `score override posts a reason and preserves the AI score after reload` |
| Review resolution and marking retry | `marks a flagged report as checked and clears its notice`, `retries failed marking and displays the marking notice` |
| Topic guide | `topics list core first with PDF sources and opening questions` |
| Student joins inside the window | `student Join unlocks when the slot opens and the interview list refreshes` |
| Live completion and topic progress | `student completes a live interview with streamed questions, playback acknowledgements and neutral copy`, `student advances to Topic 2 of 5 within the same connection (spec 35)` (fixme) |
| Reconnect and Leave | `student reconnects with a fresh join ticket, then confirms Leave` |
| Legacy redirects | `old teacher URLs redirect to the Viva form, class view and report`, `old student URLs redirect to My interviews` |
| Accessibility | `home has no serious or critical axe violations`, `create has no serious or critical axe violations`, `preparing has no serious or critical axe violations`, `class has no serious or critical axe violations`, `report has no serious or critical axe violations`, `topics has no serious or critical axe violations`, `my-interview has no serious or critical axe violations`, `setup has no serious or critical axe violations`, `live has no serious or critical axe violations` |

- **2026-12-11** — Fixed 19 validator errors in the follow-ups filed by spec 33. Specs 35 and 36 now authorize
  specific edits to ancestor-owned files in Scope, include Steps and explicit non-scope, and define unit and static
  checks. Spec 33 retains browser verification for both fixes. The validator passed with 0 errors and 83 warnings.
  Headless Chromium passed 35 checks (16 workflows, 9 axe scans, 10 visuals) in 29.8 s. Both `fixme` cases, all
  assertions, and baselines were preserved. All 90 client and 283 server unit tests passed, as did both typechecks,
  both builds, the strict Playwright typecheck, and client lint (0 errors, 17 existing warnings). No focused unit
  tests or tagged deferrals applied. The app fixes and browser rechecks await specs 35 and 36. No Git remote.
