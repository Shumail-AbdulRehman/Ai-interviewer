# Spec 39 — Workspace colour tokens

**Status:** Done
**Depends on:** 33
**Model:** Light — `claude-haiku-4-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/workspaceColourTokens.test.ts`, `specs/inventory/39-workspace-colour-tokens.md`
**Reuses:** `DESIGN-SYSTEM.md#colour-tokens`, `client/src/index.css`, `client/src/styles/workspace.css`, `client/src/pages/teacher/ClassroomRoster.tsx`, `client/tests/designTokens.test.ts`

## Goal

Use the approved palette and elevation in the shared workspace. The menu and dialog still use old RGB
values, and the roster repeats an old menu shadow.

## Scope

- Replace raw colours and the roster's custom shadow in the referenced shared styles and roster page with
  approved colour and elevation tokens. Remove the unused old token stylesheet and unreferenced React and Vite
  starter SVGs after verifying that no runtime or build entry uses them.
- This spec may edit the referenced stylesheet and roster page and remove `client/src/styles/tokens.css`,
  `client/src/assets/react.svg` and `client/src/assets/vite.svg`. Preserve shared focus and motion styles.

## Explicit non-scope

- The approved palette stays with spec 04 and title typography with spec 36. Keep the layout, CV flow and `design/`.

## Steps

1. Verify references and identify effective colours in the shared styles and roster menu.
2. Reuse the existing colour and shadow variables. Remove verified unreferenced assets.
3. Extend the source coverage pattern from the colour-token tests.

## Done when

- [x] The source check confirms no raw colours or palette classes in the shared workspace files in scope. [unit]
- [x] Client unit suite, typecheck, lint and build pass. [static]

## Log

- **2026-12-11** — Switched the shared scrim and confirmation backdrop to the existing ink token at their
  original 36% and 40% opacities. The mobile and roster menus use `shadow-lg`. The dialog uses the standard
  `shadow` because the design system reserves the larger elevation for floating menus. Kept the existing
  token aliases, layout, focus, and motion. Removed `client/src/styles/tokens.css` and the React and Vite
  starter SVGs after confirming they had no runtime or build references. The built CSS resolves the new rules
  to the approved colours and elevation.
- Both new source checks failed on the old literals and passed after the fix. The combined focused run with
  `designTokens.test.ts` passed 4 tests. The full client unit suite passed all 97 tests, with zero failures or
  skips. `npx tsc -b`, `npm run lint`, and `npm run build` passed. Lint reported 0 errors and the same 17 baseline
  warnings. Clearing those warnings would require changes outside the spec's colour and elevation scope.
- No Done-when items needed deferral. GitHub issue and PR steps were skipped because the repository has no remote.
- **2026-12-11** — Removed the deleted `client/src/styles/tokens.css` from `Reuses` and kept its removal in Scope.
  The validator had flagged the stale path as an invented reference. The validator and runner gate now pass with
  zero errors across 45 specs and 77 nonblocking warnings. Both workspace source checks and both design-token
  checks passed in the focused run. All 97 client unit tests passed with zero failures or skips. `npx tsc -b`,
  `npm run lint` (0 errors and 17 existing warnings), and `npm run build` passed. No checks needed deferral.
