# Spec 04 — Client design tokens and fonts

**Status:** Done
**Depends on:** Spec 00
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/src/index.css`, `client/package.json`, `client/package-lock.json`, `client/src/lib/designTokens.ts`, `client/tests/designTokens.test.ts`, `specs/inventory/04-client-design-tokens.md`
**Reuses:** `DESIGN-SYSTEM.md#colour-tokens`, `DESIGN-SYSTEM.md#typography`, `DESIGN-SYSTEM.md#states-and-motion`, `design/v3/styles.css`

## Goal

The approved token system exists in the app: every colour, font, size, radius, shadow and motion value from
`DESIGN-SYSTEM.md` is available as a CSS variable and a Tailwind utility, and the fonts load. No screen is restyled here.

## Scope

- `client/src/index.css` (29 lines today, Tailwind 4 with an `@theme inline` block mapping `--ui-*` variables):
  - Define the colour tokens from `DESIGN-SYSTEM.md` as custom properties and expose them through `@theme inline`
    under the exact token names (`--color-canvas`, `--color-surface-2`, `--color-ink-3`, `--color-blue-tint`, …) so
    utilities like `bg-surface-2` work.
  - Font tokens: `--font-sans` = Hanken Grotesk stack; `--font-urdu` = Noto Naskh Arabic. Global `tnum`, body 14px /
    1.55 on `canvas` with `ink` text, antialiasing.
  - Radii (`sm`/`md`/`lg`), the two shadows, the type scale sizes, the motion curves and durations as variables.
  - Global focus-visible ring and the `prefers-reduced-motion` reset.
  - Keep the existing `--ui-*` variables working (map them to the nearest new token) so current pages do not break
    before spec 32 removes them; list each mapping in the Log.
- Fonts: add `@fontsource-variable/hanken-grotesk` (or `@fontsource/hanken-grotesk` weights 400–700 if the variable
  package does not exist; check npm and record which) and `@fontsource/noto-naskh-arabic` (400, 500); import them in
  `index.css`. Remove nothing from `package.json` (old fonts go in spec 32).
- `client/src/lib/designTokens.ts`: a typed list of token names (colours, verdict kinds) for view-models and tests.

## Explicit non-scope

- Components and the app shell → spec 13. Any page → specs 25–31. Removing old font packages and `--ui-*` aliases → spec 32.

## Reuse first

- Tailwind 4 `@theme inline` is already set up in `index.css`; extend it rather than adding a config file.
- `@fontsource/noto-sans-arabic` is installed; the design uses Naskh, so add Naskh rather than reusing Sans Arabic.

## Steps

1. Verify the font package names on npm; install them.
2. Rewrite `index.css` per Scope; keep legacy aliases.
3. Write `designTokens.ts` (token names only, no hex) and its test.
4. Build and open any existing page: it still renders (record a screenshot path or note in the Log).

## Done when

- [x] `node --experimental-strip-types --test tests/designTokens.test.ts` passes: the token name list matches every
      colour row of `DESIGN-SYSTEM.md` (the test reads `index.css` and asserts each `--color-<name>` is defined, and
      that no other `--color-*` is defined besides the legacy aliases). [unit]
- [x] `npm test` (client) passes with 0 failures; count in the Log. [unit]
- [x] `grep -E "#[0-9a-fA-F]{3,6}" client/src --include=*.tsx -r` finds no new matches introduced by this spec. [static]
- [x] `specs/inventory/04-client-design-tokens.md` lists the variables, utilities and font packages. [static]
- [x] `npx tsc -b` and `npm run lint` pass with 0 errors and no new warnings. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Added the 19 approved colors, typography, spacing, radii, elevation and motion tokens in
  `client/src/index.css` with Tailwind 4 utilities, global tabular numerals, a two-part focus ring and a 1 ms
  reduced-motion reset. npm confirmed the variable Hanken package exists. Installed
  `@fontsource-variable/hanken-grotesk` and `@fontsource/noto-naskh-arabic`, both 5.3.1, and imported the Naskh
  400 and 500 weights. Added typed color and verdict lists in `client/src/lib/designTokens.ts`. Verdict names
  match the class-view DTO, including `not` and `not_asked`.

  The existing stylesheet imported its old token values from `client/src/styles/tokens.css`. Replaced that
  import with aliases in the owned stylesheet and kept the workspace stylesheet import. The legacy serif
  alias resolves to the approved sans stack, and warning colors use the red problem tokens. Urdu runs use
  `lang="ur" dir="rtl"` with the design system's sans fallback stack. The reduced-motion rule lives in the
  first cascade layer so its important declarations take priority over the existing workspace reset.

  Legacy `--ui-*` mappings (the values below are all CSS variable references).

  | Legacy variable | Target |
  | --- | --- |
  | `--ui-canvas` | `--canvas` |
  | `--ui-paper` | `--surface` |
  | `--ui-subtle` | `--hover` |
  | `--ui-ink` | `--ink` |
  | `--ui-secondary` | `--ink-2` |
  | `--ui-muted` | `--ink-3` |
  | `--ui-rule` | `--line` |
  | `--ui-control-border` | `--line-strong` |
  | `--ui-accent` | `--blue` |
  | `--ui-accent-hover` | `--blue-hover` |
  | `--ui-accent-soft` | `--blue-tint` |
  | `--ui-on-accent` | `--surface` |
  | `--ui-success` | `--blue` |
  | `--ui-success-soft` | `--blue-tint` |
  | `--ui-warning` | `--red` |
  | `--ui-warning-soft` | `--red-tint` |
  | `--ui-danger` | `--red` |
  | `--ui-danger-soft` | `--red-tint` |
  | `--ui-focus` | `--blue` |
  | `--ui-font-sans` | `--font-sans` |
  | `--ui-font-serif` | `--font-sans` |

  Verified in `client` with 2/2 focused unit tests and 17/17 tests across the unit suite.
  `npx tsc -b`, `npm run lint` and `npm run build` passed. Lint had 0 errors and the same 28 warnings
  as the baseline. The TSX hex scan returned 0 matches before and after. Tailwind compiled 94 utility examples.
  The production preview rendered `/login` in Chrome using local placeholder Supabase settings. The browser
  confirmed the global type and colors, the 2 px keyboard focus ring and gap, Hanken and Naskh font loads,
  and 1 ms transitions and animations under reduced motion. Screenshot at
  `/tmp/viva-spec04-browser/sign-in.png`.

  The repository has no remote, so the GitHub issue and PR steps were skipped. No Done-when items were deferred.
