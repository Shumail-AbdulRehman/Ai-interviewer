### `viva-round4-theme`
`client/src/index.css`, `client/src/lib/designTokens.ts`, `client/package.json`, and `client/package-lock.json` — Expose the approved palette and notice borders, Figtree body type, Bricolage display type, Noto Naskh Arabic runs, responsive typography, spacing, radii, elevation, and focus. Pair display sizes such as `text-title` with `font-display`. Use `rounded-(--radius-r)` for the 11px radius.
**Use instead of:** local token tables, font imports, and style literals.
**Added by:** spec 65.

### `viva-round4-motion`
`client/src/components/viva/ui/motion.css`, `client/src/index.css` — Supply `motion-rise`, `motion-wipe`, `motion-grow`, `motion-median`, `motion-live-ring`, `motion-color`, `motion-press`, `motion-reveal`, `motion-spinner`, the three `motion-voice-*` states, `motion-question`, and `motion-answer`. Set the zero-based `--motion-index` on staggered items and `--motion-bar-count` on the median label when the histogram has other than eleven bars. Reduced motion rests the animations and replaces spinner rotation with a fade.
**Use instead of:** screen-specific keyframes and reduced-motion overrides.
**Added by:** spec 65.

### `viva-round4-token-tests`
`client/tests/designTokensRound4.test.ts` — Compares the palette to the design system, checks the fonts in the compiled production CSS and assets, and verifies the reduced-motion spinner and rest states.
**Use instead of:** manually comparing the palette or inspecting font imports and animation fallbacks.
**Added by:** spec 65.

### `viva-existing-page-title`
`client/src/components/viva/ui/product-wrappers.css` and `client/tests/vivaTitleTypography.test.ts` — Preserve the existing `PageHead` at 26px and weight 600 in production while exposing the responsive 46px and 34px title token for redesigned screens.
**Use instead of:** adding page-specific title overrides during the rollout.
**Added by:** spec 65.
