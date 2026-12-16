# Spec 104 — Charts and shared parts

**Status:** Done
**Depends on:** 101
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/components/viva/charts/`, `client/src/lib/chartModel.ts`, `client/tests/chartModel.test.ts`
**Reuses:** `design/v3/shell.js`, `DESIGN-SYSTEM.md#charts`

## Goal

One set of shared parts and charts that every page uses.

## Scope

- Charts: day bars, marks line with the middle half, trend line, three-part bar, share bar, histogram. Plain SVG and CSS, no new library.
- One tooltip that works by pointer and by keyboard.
- Restyle the existing shared parts: button, tabs, notice, page head, avatar, verdict marks, number strip. Add panel, course tile and menu.
- Pure number work goes in `client/src/lib/chartModel.ts`.
- This spec may edit: `client/src/components/viva/ui/`.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- Placing charts on pages → spec 106-113.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/chartModel.test.ts` passes: scales, quartile bands, empty data, one point and all-zero days draw without errors. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs. Charts are plain HTML and SVG with one shared tooltip; no chart library was added.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
