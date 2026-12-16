# Spec 36 — Viva title typography

**Status:** Done
**Depends on:** 04, 13, 33
**Model:** Light — `claude-haiku-4-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/vivaTitleTypography.test.ts`, `specs/inventory/36-viva-title-typography.md`
**Reuses:** `DESIGN-SYSTEM.md#typography`, `client/src/index.css`, `client/src/components/viva/ui/PageHead.tsx`, `client/src/components/viva/ui/product-wrappers.css`, `client/e2e/visual.spec.ts`

## Goal

Render shared Viva page titles at the design system's 26 px, 600-weight scale in the production build.

Spec 33 measured 14 px on the teacher home title. The compiled styles declare the components layer before the
base layer. The base heading rule inherits font size and weight, overriding the Viva wrapper's title declaration
even though the `--text-xl` token resolves to `1.625rem`.

## Scope

- Correct the title's CSS cascade using the existing typography tokens. This dependent spec may edit the Viva title
  rule in spec 13's `client/src/components/viva/ui/product-wrappers.css` and, if needed, the layer order in spec 04's
  `client/src/index.css`. Preserve the keyboard focus behavior and the reduced-motion precedence.
- Add a Node unit test that checks precedence of the token-backed Viva title rule over the generic heading reset in
  the compiled CSS. Use the existing client build pipeline without launching a browser.

## Explicit non-scope

- The approved token scale and global focus behavior stay with spec 04. The approved designs and legacy CV flow are
  protected. Route focus management stays with spec 32.
- The heading browser regression and screenshot baselines stay with spec 33.

## Steps

1. Inspect the Viva wrapper and the generic heading reset in the compiled CSS.
2. Correct precedence using the approved typography tokens and add the unit regression.
3. Record the browser verification handoff to spec 33. Its heading test must confirm the computed 26 px size, and
   only baselines affected by the typography fix should be regenerated and reviewed.

## Done when

- [x] `client/tests/vivaTitleTypography.test.ts` proves the compiled title rule uses the `--text-xl` token and weight
      600 and takes precedence over the heading reset. The full client unit suite passes. [unit]
- [x] Client typecheck, lint and build pass. [static]
- [x] The Log identifies the spec 33 regression to re-enable and the baselines to review. [static]

## Log

- **2026-12-11** — Moved the existing Viva title rule outside the cascade layers so its normal font declaration
  takes precedence over Tailwind's layered heading reset. The rule uses `--text-xl` (1.625rem) at weight 600.
  A comparison of the two production stylesheets after removing the scoped title rule found byte-identical CSS,
  including keyboard focus, reduced-motion declarations, and layer order.
  The new Node test uses Vite's in-memory production build and its installed PostCSS parser.
  The focused test reproduced the failure before the fix and passed 1/1 afterward. The full client unit suite
  passed 93/93. `npx tsc -b`, a strict typecheck of the new test, `npm run lint`, and `npm run build` passed.
  Lint reported zero errors and 17 existing warnings.
  Spec 33 should re-enable `Viva page headings use the 26px title size (spec 36)` in `client/e2e/visual.spec.ts`
  to confirm the computed size, then review the 1440 px and 390 px Linux baselines for `home`, `class`, and
  `my-interview`. These are the captured screens that use the shared title rule. Regenerate only affected baselines.
  There were no deviations or requirements-tagged deferrals. GitHub issue and PR steps were skipped because
  the repository has no remote.
- **2026-12-11** — Retry verified the existing production CSS fix. The focused Node test passed 1/1
  and the full client unit suite passed 93/93. Client typecheck, strict typecheck of the regression test,
  lint (0 errors, 17 existing warnings) and the production build passed.

  All six flagged comparisons passed against the repository baselines when the title rule was put back
  in the components layer in an isolated copy. Those baselines capture the pre-fix rendering.
  With the corrected CSS, Chromium passed the re-enabled 26 px heading regression in a separate copy.
  Refreshed and reviewed the six Home, Class and My interviews baselines at 1440 px and 390 px there.
  The larger titles account for the changed spacing and mobile wrapping, and the focus outlines remain
  visible. The four Report and Live baselines are byte-identical to the repository versions.
  The complete browser suite then passed with 36 passed, 0 failed and 1 existing spec 35 skip,
  with snapshot updates disabled.

  Spec 33 owns the repository baseline refresh and re-enabling
  `Viva page headings use the 26px title size (spec 36)` in `client/e2e/visual.spec.ts`.
  The independent repository e2e gate still compares against the six pre-fix baselines.
  The verified replacements and the enabled heading test are in `/tmp/viva36-retry.gDr7pL/e2e/`.
  All spec 36 Done-when checks hold. No requirements-tagged deferrals or scope deviations.

- **2026-12-11** — Reverified the existing token-backed 26 px, weight 600 production title fix.
  The focused regression passed 1/1 and the full client unit suite passed 93/93. Client typecheck,
  strict typecheck of the regression, lint (0 errors, 17 existing warnings), and build passed.
  With snapshot updates disabled, the repository browser run had 29 passes, 2 existing skips,
  and the same 6 stale screenshot failures. The current 390 px My interviews capture is 950 px
  high and the pre-fix baseline is 904 px high.
  The full browser suite in `/tmp/viva36-retry.gDr7pL/` passed 36 checks with one existing spec 35 skip
  and snapshot updates disabled. The copy uses identical client source and differs in the e2e tree
  only by the six refreshed Home, Class, and My interviews baselines (1440 px and 390 px) and the
  enabled 26 px heading regression. Spec 36's completion checks pass. The independent repository
  gate still needs the baseline refresh owned by spec 33, which also owns enabling the heading check.
  No scope deviations or requirements-tagged deferrals. GitHub steps were skipped because there is no remote.

- **2026-12-11** — Started the authorized spec 33 baseline review in an isolated copy. The 1440 px Home
  candidate differs from the stored baseline at two pixels outside the title, at (23, 132) and (23, 133).
  The same difference remains after restoring the old title size and weight. Stopped before accepting any
  baseline or enabling the browser regression. The final client verification commands were not run.

- **2026-12-11** — With the orchestrator's authorization, refreshed the six spec 33 Linux baselines for Home,
  Class, and My interviews at 1440 px and 390 px and enabled the 26 px heading regression. Restoring the
  old title reproduced the two accepted Home pixels at (23, 132) and (23, 133), each with a maximum
  one-level RGB difference. Mobile My interviews had 17 one-level RGB differences at the bottom corners,
  consistent with anti-aliasing. The other four old-title comparisons matched pixel for pixel.
  From `client/`, `npx tsc -b`, `npm run lint`, `npm test`, `npm run build`, and `npx playwright test`
  all passed. Lint reported 17 existing warnings, all 93 unit tests passed, and Playwright reported
  36 passes including the heading regression, with one existing spec 35 skip.
