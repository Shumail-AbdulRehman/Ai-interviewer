# Spec 119 — Round 5 verification pass

**Status:** Done
**Depends on:** 100-118
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `docs/research/round5-acceptance.md`
**Reuses:** `design/v3/`, `specs/DESIGN-SYSTEM.md`

## Goal

Prove the finished app against the approved design and the decisions, from a clean state.

## Scope

- Re-check each `Done when` of specs 101 to 118 and compare each screen with `design/v3` at 1440 and 390.
- Run both unit suites, both builds and the browser suite.
- Search for leftovers: old tokens, unused files, duplicate helpers, unused endpoints.
- Update `ARCHITECTURE.md`, `AGENT-GUIDE.md`, `PRODUCT.md`, `INVENTORY.md`, the index and the tracker.

## Explicit non-scope

- Open items of specs 98 and 99 (real recordings, real interview, reply speed) → spec 99.

## Reuse first

- The checks already written in specs 101 to 118.

## Steps

1. Run everything, compare, fix small faults, record the rest.

## Done when

- [x] `cd server && npm test` and `cd client && npm test` pass with 0 failures; the counts are in the Log. [suite]
- [x] `cd client && npx playwright test` passes with 0 failures; the count is in the Log. [suite]
- [x] No round 4 token or font name remains in `client/src`. [static]
- [x] Typecheck and lint pass in both packages. [static]
- [x] `cd server && npm run build` and `cd client && npm run build` pass. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request. Report: [round 5 acceptance](../docs/research/round5-acceptance.md).
- All 637 server and 205 client unit tests, 126 browser tests, both typechecks and both builds pass; client lint has 0 errors and 14 warnings.
- No old colour or font name is left in `client/src`, and no reachable file or export is unused. The remaining unreached files are the protected old pages and what they import, and older starter files (`App.tsx`, `components/ui/`).
- Updated `ARCHITECTURE.md`, `AGENT-GUIDE.md`, `PRODUCT.md`, the inventory, the index and the tracker.
- Not checked: the real database, a real account and a real interview.
