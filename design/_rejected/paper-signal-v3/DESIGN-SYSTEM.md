# Design system

**Source: design/v3 (approved 2026-12-12).** Transcribed from `design/v3/styles.css`, `design/v3/motion.css` and
`design/v2/NOTES.md` (motion). Round 4 direction "Paper + Signal" on sage; history in `design/README.md`.
This is a closed list: a token not listed here does not exist. It replaces the round-3 list (blue / red / Hanken
Grotesk); those token names are removed by spec 65.

## Direction

Calm sage canvas, warm confident display type, dense but readable data. **Sections are separated by rules, not
cards**: a raised surface (near-white + soft shadow) is only for things that are selected, typed into, quoted, or
floating. Colour carries meaning: forest = understood / live / primary action; ochre (hatched) = partly / worth a
look / retake; clay = not understood / missed / errors. Everything else is ink on sage.

## Colour tokens

Implemented by spec 65 as CSS custom properties in `client/src/index.css`, exposed to Tailwind 4 through
`@theme inline` with the same names, so code writes `bg-canvas`, `text-ink-3`, `border-line`, `bg-forest-tint`.

| Token | Value | Use |
| --- | --- | --- |
| `canvas` | `#edf1ec` | page background |
| `sidebar` | `#e1e8e0` | sidebar, segmented-control track, neutral avatar |
| `surface` | `#fbfcfa` | raised things: selected nav item, inputs, quoted answers, dialogs, text on dark buttons |
| `inset` | `#f3f6f2` | table row hover, "what's wrong / right idea" panel, neutral notice |
| `hover` | `#d8e1d6` | ghost button and nav hover |
| `line` | `#d5ddd3` | rules between sections and rows |
| `line-strong` | `#bcc8ba` | input and secondary button borders, table header rule, "not asked" outline |
| `ink` | `#171c18` | primary text |
| `ink-2` | `#3e463f` | secondary text, body copy in muted places |
| `ink-3` | `#59625a` | labels, meta, table headers (≥ 5:1 on `canvas` and `sidebar`) |
| `forest` | `#1f4d3b` | primary button, links, understood, live marker, focus ring, brand mark |
| `forest-hover` | `#2d6a52` | primary button hover |
| `forest-tint` | `#dcebe1` | live/progress notice, estimate panel, bulk-selection bar, right-answer highlight, input focus ring |
| `ochre` | `#c98d1c` | partly (hatched), worth-a-look dot, current topic in the live progress, brand mark dot |
| `ochre-ink` | `#7a520c` | text on/near ochre meaning ("Worth a look", "Partly", retake status) |
| `ochre-tint` | `#f6e8cb` | flag line in the report, reconnecting notice, partly hatch background |
| `clay` | `#b9472a` | not understood, missed, low scores (< 5), errors, danger button, attention count |
| `clay-ink` | `#8f321b` | text meaning "not understood" / "missed", wrong words in quotes |
| `clay-tint` | `#f5dfd6` | error notice background |

Notice borders (only inside `.notice` variants): clay `#ebc3b4`, ochre `#ead39f`, forest `#bcd5c4`. Exposed as
`notice-clay-line`, `notice-ochre-line`, `notice-forest-line`.

Verdict encoding (never colour alone): understood = solid `forest` square; partly = `ochre` diagonal hatch on
`ochre-tint` with an `ochre` 1.2px inner outline; not understood = solid `clay` square; not asked = 1.5px
`line-strong` inner outline. Every chart also has counts in text or an `aria-label`.

## Typography

- **Display: Bricolage Grotesque** (variable, `@fontsource-variable/bricolage-grotesque`), weights 500 / 650 / 750:
  page titles, section titles, topic names, big numbers, the class summary sentence, the report verdict, the live
  question, the brand word "viva".
- **Text: Figtree** (variable, `@fontsource-variable/figtree`), weights 400 / 500 / 600 / 650 / 700: everything
  else. `font-variant-numeric: tabular-nums` globally.
- **Urdu script: Noto Naskh Arabic** (already installed), on Urdu runs only, `dir="rtl"`, 18px, line-height 1.9.
- No mono font, no all-caps labels, no text below 13px.

| Token | Size / line / tracking | Font | Use |
| --- | --- | --- | --- |
| `text-title` | 46px / 1.04 / −0.045em, 650 | display | page title (34px under 860px) |
| `text-h2` | 24px / 1.2 / −0.03em, 650 | display | section title |
| `text-h3` | 17.5px / 1.3 / −0.015em, 650 | display | topic and item titles (20px in report topics) |
| `text-lede` | 27px / 1.28 / −0.025em, 500 | display | class summary sentence (22px under 860px) |
| `text-verdict` | 22px / 1.35 / −0.02em, 500 | display | report verdict (19px under 860px) |
| `text-stat` | 38px / 1.1 / −0.04em, 650 | display | metric strip numbers |
| `text-score` | 22px, 650 | display | score in tables |
| `text-big-score` | 84px / 0.9 / −0.06em, 650 | display | report score (64px under 860px) |
| `text-question` | clamp(28px, 3.4vw, 42px) / 1.18 / −0.03em, 600 | display | live question (27px under 860px) |
| `text-countdown` | 64px / 1 / −0.05em, 650 | display | student "time left" |
| `text-body` | 15.5px / 1.55, 400 | text | body |
| `text-label` | 14px, 650 | text | metric labels, table headers, step kinds, meta |
| `text-small` | 14px | text | hints, secondary lines |
| `text-caption` | 20px / 1.5 | text | live answer caption |

## Spacing, radii, elevation

- Spacing: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 px (`s1`…`s10`).
- Page padding: 26px top, 48px sides, 72px bottom; 18px under 860px. Section rhythm: 34px above a section, 30px
  between a heading band and its rule.
- Radii: `r-sm` 8px (small buttons), `r` 11px (buttons, inputs), `r-lg` 14px (raised items, notices, panels),
  `r-xl` 20px (dialogs). Circles for avatars and dots.
- Elevation: `shadow-raise` = 0 0 0 1px `line` + 0 6px 16px −12px ink at 45% (selected nav, raised panels);
  `shadow-pop` = 0 0 0 1px `line` + 0 24px 48px −24px ink at 45% (dialogs only). No other shadows.

## Layout conventions

- **App shell:** 292px `sidebar` column, sticky, full height: brand → course switcher (raised) → main nav (Home,
  Students, New assignment) → assignment list grouped **Open / Finished** (each item: title, `done/total`,
  one status line, a 4px progress tick: forest done, clay missed, `line-strong` rest) → user at the bottom.
  Student shell: brand → My interviews, Courses → user. Under 860px the sidebar becomes a top bar with brand and
  Home / Students only.
- **Content:** full width beside the sidebar, left aligned. Narrow pages (student pages, states) cap at 860px.
- **Page head:** back link (`← Parent`, 600, `ink-3`) left, actions right on one row → title → one meta row
  (`ink-2`, items 22px apart). Under 860px actions take the full row.
- **Bands:** a summary band (lede, verdict, slot) sits between two `line` rules. Metric strips are one row of
  cells split by vertical `line` rules, no boxes. Two-column regions are split by a vertical rule (2.4fr / 1fr);
  they stack under 1100px.
- **Tables:** no container; header row with a 1.5px `line-strong` rule, rows 15px/16px padding with `line` rules,
  `inset` on hover. First column 12px inset.

## Component conventions

| Component | Notes |
| --- | --- |
| Button | `r` radius, 10/17px padding, 650; primary `forest` (hover `forest-hover`), secondary `surface` + `line-strong` border, ghost transparent (hover `hover`), danger `clay`; `sm` 6/12px 14px `r-sm`; `lg` 13/22px 16.5px `r-lg`. Press scale .98 |
| Input | 44px min height, `line-strong` border, `surface`, focus border `forest` + 3px `forest-tint` ring |
| Segmented filter | `sidebar` track, 4px padding; selected item `surface` + small shadow; counts in `ink-3` |
| Status tag | dot + text, no pill: neutral `ink-3` dot; live `forest`; worth a look `ochre`; missed `clay` square dot; not taken / scheduled hollow ring; retake open hollow `ochre` ring with `ochre-ink` text |
| Verdict mark / label | 17px squares in tables, 13px in labels with text; encoding above |
| Unit chart | one square per student, 3px gap (2px under 860px), rows: understood → partly → not; wipes in |
| Histogram | 11 bars 0–10, forest ≥ 5, clay < 5, 1.5px ink baseline, dashed median line with label |
| Score | display 22px; clay below 5 |
| Notice | `r-lg`, 16/18px padding, dot or spinner + bold title + text + optional action; neutral (`inset`), forest, ochre, clay variants |
| Attention list | rows between rules: dot (clay / ochre / forest), bold lead + muted rest, action button |
| Probe trail | vertical list, 11px ring dots joined by a 1.5px `line-strong` line; the step where understanding broke has a `clay` ring on `clay-tint` and `clay-ink` label; answers in `surface` boxes; wrong words `clay-ink` with a wavy `clay` underline; right words `forest` on `forest-tint` |
| Examiner voice mark | 64px circle: speaking = `forest` with 5 `surface` bars; listening = `surface` with `forest` ring; thinking = `sidebar` with 3 `ink-3` dots |
| Retake panel | bulk bar (`forest-tint`) appears when rows are selected; panel is raised `surface`: deadline date + time, optional note, primary "Give retake to N", cancel; footnote "Their latest interview counts" |
| Dialog | `surface`, `r-xl`, `shadow-pop`, max 480px; actions right |

Icons: 18px line icons, 1.8 stroke, `currentColor` (`react-icons/lu`, already installed).

## States and motion

From `design/v2/NOTES.md`. Curves: `ease-out` = cubic-bezier(.22, 1, .36, 1); `ease-in-out` =
cubic-bezier(.65, 0, .35, 1). Durations: `fast` 150ms, `base` 240ms, `slow` 520ms.

| What | Motion |
| --- | --- |
| Page heading, sub, lede, metric strip, verdict, slot band | rise 8px + fade, 420ms ease-out, 40ms stagger, once |
| Unit chart rows | clip wipe left→right 700ms ease-out, rows 60ms apart, once |
| Histogram | bars scaleY from the axis 520ms ease-out, 30ms stagger; median label after |
| Live marker ("interviewing now" only) | 9px fading ring, 2s loop |
| Buttons / nav / inputs | colour 150ms; press scale .98 in 90ms |
| Inline reveals (change mark, retake panel, transcript) | rise 8px + fade 240ms |
| Spinner | rotate 900ms linear |
| Examiner speaking / listening / thinking | bars scaleY .45↔1 900ms loop / ring 0↔8px `forest-tint` 1.6s / dots fade 1.1s |
| New question | rise 8px + fade 360ms |
| Student's turn | answer rule turns `forest`, 240ms |

Never animate layout properties. Under `prefers-reduced-motion: reduce` everything rests at its end state; the
spinner becomes a 1.6s opacity fade. Every data screen has loading, empty, error and populated states;
`design/v3/states.html` is the reference.

## Accessibility floor

- Text contrast ≥ 4.5:1 for every text token on `canvas`, `sidebar`, `surface`, `inset` and the tints it sits on.
- Focus: 2.5px `forest` outline, 2px offset, on every interactive element.
- Targets ≥ 36px desktop, ≥ 44px for student primary actions and the live controls.
- Verdicts always shape/pattern + text; charts carry `aria-label`s with counts.
- Live state changes go through an `aria-live="polite"` region; no countdown pressure during the interview
  ("About 1 minute left" only near the end).
