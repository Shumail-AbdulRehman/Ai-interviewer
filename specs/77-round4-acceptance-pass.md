# Spec 77 — Round-4 acceptance pass

**Status:** Blocked
**Depends on:** 76
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `docs/research/round4-verification.md`, `specs/inventory/77-round4-acceptance-pass.md`
**Reuses:** `specs/`, `design/v3/`, `specs/DESIGN-SYSTEM.md`

## Goal

Confirm specs 59–76 hold together from a clean install and nothing from the old look or slot scheduling remains.

## Scope

- Clean install and build of server and client; run both unit suites (the spec runner's gate runs the browser suite).
- Re-check every `Done when` box in specs 60–76.
- Sweep: no raw hex or round-3 token names in `client/src` outside `index.css`; no slot-only copy ("slot",
  "daily hours", "new slot") in student or teacher screens; no duplicated component that already exists in
  `components/viva/ui/`.
- Write the verification report with counts, sweep results and any follow-up specs (numbered after 77).

## Explicit non-scope

- Fixes larger than a few lines → spec 59 (new follow-up specs are numbered after 77).

## Steps

1. Run the clean install, builds and all suites; record real counts.
2. Re-check each earlier `Done when` and run the sweeps.
3. Write the report and the Log.

## Done when

- [x] Server and client unit suites pass from a clean install, with real counts in the report. [unit]
- [x] Typechecks, lint (0 errors) and both builds pass. [static]
- [ ] The sweeps find no round-3 tokens, raw hex, slot-only copy or duplicate components. [static]

## Log

- **2026-12-13** — Wrote the [round-4 verification report](../docs/research/round4-verification.md) and its
  [inventory entry](inventory/77-round4-acceptance-pass.md). Rechecked all 65 acceptance items in specs 60–76.
  The isolated clean installs added 370 server and 455 client packages. Temporary npm and Prisma caches resolved
  read-only home cache errors. Prisma generation used a placeholder URL.
- Passed 75 focused server and 121 focused client unit tests, followed by all 519 server and 184 client unit
  tests. Both typechecks and builds passed. Client lint reported zero errors and 15 existing warnings, and
  Vite reported its existing chunk-size advisory. The 59 mocked Chromium checks passed with zero skips and
  snapshot updates disabled. Two additional temporary Chromium probes reproduced the live error copy and
  measured the Topics metric separator gap. No new unit tests are named by this verification spec.
- The sweep found zero raw hex matches and no duplicate shared primitive. Live advises checking a slot after
  a deadline-only join fails. Button and Notice retain unused round-3 color aliases, and the unrouted Toaster
  retains a Chakra blue value. The two My interviews slot labels apply only to legacy grants as required by
  specs 59, 63 and 73. The five palette matches in protected CV pages are the existing spec 65 exception.
  The combined sweep box stays open because the live error and retired names require source edits outside this
  spec's owned files. Numbered follow-ups 78–82 are in the report because the Scope authorizes the report.
  GitHub issue and PR steps were skipped because the repository has no remote.
- Specs 60–77 list no requirements-tagged acceptance items. Deferred: needs representative class load, a
  PostgreSQL test database, and real OpenAI and ElevenLabs credentials for the class-scale concurrency follow-up.
