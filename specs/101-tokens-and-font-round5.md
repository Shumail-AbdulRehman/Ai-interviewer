# Spec 101 — Tokens, font and component styles

**Status:** Done
**Depends on:** 100
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/src/styles/viva.css`, `client/tests/designTokensRound5.test.ts`
**Reuses:** `design/v3/styles.css`, `design/v3/motion.css`, `DESIGN-SYSTEM.md#colour-tokens`

## Goal

The new colours, font, spacing and component styles exist in the app, and the old sage and serif-like look is gone.

## Scope

- Replace the colour, type, radius and motion tokens with the list in `DESIGN-SYSTEM.md`. Remove the round 4 names and fonts.
- Bundle Schibsted Grotesk from fontsource; keep Noto Naskh Arabic for Urdu.
- Write the component styles of the approved design once, in `client/src/styles/viva.css`, using only tokens. Pages use these class names, plus Tailwind utilities for one-off layout.
- Rewrite the token tests for the new list.
- This spec may edit: `client/src/index.css`, `client/src/lib/designTokens.ts`, `client/package.json`.
- Fix or replace older tests that only describe the old look; keep what they prove about behaviour.

## Explicit non-scope

- Changing any page's structure → spec 105-117.
- Chart components → spec 104.

## Reuse first

- Everything in **Reuses**, the existing API calls and the existing models. Do not write a second version of a rule that already exists.
- Only tokens from `DESIGN-SYSTEM.md`.

## Steps

1. Write the pure logic and its test.
2. Build the part to match the approved design at 1440 and 390 pixels.
3. Run the checks below and record the counts.

## Done when

- [x] `cd client && node --experimental-strip-types --test tests/designTokensRound5.test.ts` passes: the stylesheet holds exactly the approved colours, the font is bundled, and no raw colour appears outside the token block. [unit]
- [x] `cd client && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd client && npx tsc -b && npm run lint` pass with 0 errors. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-15** — Built by Claude at the user's request, as an exception to Codex building the specs. Component styles live once in `client/src/styles/viva.css`; colours are only in its token block.
- Checked on the finished code: all 205 client unit tests, client typecheck, lint (0 errors) and build.
- No issue or PR: the repository has no remote.
