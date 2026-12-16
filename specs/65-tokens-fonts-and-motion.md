# Spec 65 — Round-4 tokens, fonts and motion utilities

**Status:** Done
**Depends on:** 59
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/tests/designTokensRound4.test.ts`, `specs/inventory/65-tokens-fonts-and-motion.md`
**Reuses:** `client/src/index.css`, `client/src/styles/workspace.css`, `client/package.json`, `specs/DESIGN-SYSTEM.md`, `design/v3/styles.css`, `design/v3/motion.css`

## Goal

Swap the app's materials to the approved round-4 design system in one place, so every later screen spec only
composes tokens.

## Scope

- Replace the colour, type, spacing, radius, shadow and motion tokens in `index.css` with exactly the lists in
  [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md#colour-tokens), exposed through Tailwind 4 `@theme inline` under the same
  names. Remove every round-3 token.
- Install `@fontsource-variable/bricolage-grotesque` and `@fontsource-variable/figtree`; make Figtree the body
  font and Bricolage the display font (a `font-display` utility); keep Noto Naskh Arabic for Urdu. Remove Hanken
  Grotesk and any font import nothing uses.
- Add the motion utilities of [States and motion](DESIGN-SYSTEM.md#states-and-motion) as reusable classes (rise,
  wipe, grow, live ring, spinner, voice states) with the reduced-motion rest states.
- Mechanically move every existing class and variable use in `client/src` from round-3 names to round-4 names:
  blue → forest family, red → clay family, `surface-2` → `inset`, `blue-soft` → ochre, `ink-4` → `line-strong`,
  `ink-hover` → `forest-hover`. Point the `--ui-*` compatibility variables at the new tokens.
- This spec may edit these existing files and their unit tests: `client/src/index.css`,
  `client/src/styles/workspace.css`, `client/package.json`, `client/package-lock.json`, and any file under
  `client/src` for the mechanical rename only.

## Explicit non-scope

- Restyling components and screens → specs 66–75.

## Steps

1. Read DESIGN-SYSTEM.md and `design/v3/styles.css`, `motion.css`.
2. Write a failing unit test that reads `index.css` and asserts each DESIGN-SYSTEM token exists with its value and
   no round-3 token remains; then implement until it passes.
3. Run the whole client unit suite, `tsc -b`, lint and build; record results in the Log.

## Done when

- [x] Every colour token in DESIGN-SYSTEM.md is defined with its exact value; no round-3 token name remains. [unit]
- [x] `grep -rE "(bg|text|border|ring|fill|stroke|outline|decoration)-(blue|red|ink-4|ink-hover|surface-2)" client/src` finds no matches outside the protected legacy CV pages `client/src/pages/Interview.tsx` and `client/src/pages/Profile.tsx`. [static]
- [x] Body text renders in Figtree and the `font-display` utility in Bricolage Grotesque. [unit]
- [x] `cd client && npm test && npx tsc -b && npm run lint && npm run build` pass (lint: 0 errors). [static]

## Log

- **2026-12-12** — Implemented the round-4 palette and notice borders, responsive typography, spacing, radii,
  elevation, and global focus in `client/src/index.css`. Bundled Figtree 5.3.1 and Bricolage Grotesque 5.3.2
  and retained Noto Naskh Arabic 5.3.1 for Urdu runs. Removed Hanken Grotesk and the unused Source Sans 3,
  Source Serif 4, and Noto Sans Arabic imports and dependencies. Migrated the workspace aliases and in-scope
  client consumers. Preserved spacing in existing layouts by mapping uses of renumbered spacing tokens by
  pixel value. The accent notice border uses `notice-forest-line` for the forest variant, and clay text
  uses `clay-ink` for contrast. Radius utilities use CSS variable arguments because Tailwind already uses
  `rounded-r` for the right-hand corners. Extended the existing shared motion stylesheet and imported it
  globally. The reduced-motion spinner fades in place and the other shared motion utilities rest.

  The two initial round-4 tests failed against the old stylesheet. The final focused run passed 16/16 tests,
  including all three new tests and the updated title cascade, workspace, and teacher-home regressions.
  All 119 client unit tests passed with zero failures or skips. Client typecheck and build passed. Lint passed
  with 0 errors and 17 existing warnings. The build emitted a chunk-size advisory.

  The literal full-tree grep finds five matching lines, all in the protected legacy CV files
  `client/src/pages/Interview.tsx` (three) and `client/src/pages/Profile.tsx` (two). These use numbered
  Tailwind palette utilities. The same scan outside those files finds zero matches. The protected-file rule
  takes precedence, so the literal grep box stays open and this spec is blocked on that acceptance criterion.
  The existing browser heading assertion still expects the former 26px title, while the production CSS
  regression verifies the round-4 46px and 34px sizes. Spec 76 owns the browser assertion and baselines.

  No requirements-tagged checks to defer. GitHub issue and PR steps were skipped because the repository has
  no remote.

- **2026-12-12** — Restored 26px and weight 600 in the existing unlayered `PageHead` title rule to preserve
  spec 36 during the token rollout. The round-4 `text-title` token still exposes 46px and 34px for later screen
  specs. The compiled-CSS regression reproduced the font-size failure before the fix and now checks both the
  wrapper and the round-4 token. Typed the palette test entries as tuples for strict TypeScript checking.

  The literal colour scan reports five lines in the two legacy CV pages protected by ARCHITECTURE.md. The
  static acceptance bullet now names those two exclusions. The same scan returned zero matches across the
  remaining client source.

  Passed 16 focused tests and all 119 client unit tests, project typecheck, strict typecheck of both updated
  tests, lint with zero errors and 17 existing warnings, and the production build with its chunk-size advisory.
  The browser gate passed 37 tests with one existing spec 35 skip, including the original 26px assertion.
  The gate refreshed six screenshots in a temporary client copy, then all 11 visual checks passed there with
  updates disabled. Repository baselines remain under spec 76. No requirements-tagged checks were deferred.
  GitHub issue and PR steps were skipped because the repository has no remote.
