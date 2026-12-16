# v2 — animate stage (2026-12-10)

Copied from v1 unchanged, then `motion.css` added and linked from every screen; `live.html` state script and the
score-override `<dialog>` in `report.html` added to carry motion. Curves and durations come only from the animate
skill's tables.

## Gate decisions (what does NOT move, and why)
| Element | Decision | Reason |
| --- | --- | --- |
| Page/route transitions | none | teachers navigate tens of times a day |
| Gradebook rows, ranked bars, figures | none | data being read must not move for style |
| Report concepts, highlighter marks | none | read repeatedly; would delay reading |
| Countdown digits | none | tabular numerals already prevent jitter |
| Live transcript words | none per word | word-by-word motion distracts a student mid-answer |

## Motion table
| Element | Trigger | Property | Duration | Easing | Reduced-motion fallback |
| --- | --- | --- | --- | --- | --- |
| Button | press | transform scale 0.97 | 120ms | cubic-bezier(0.23, 1, 0.32, 1) | no transform |
| Button, segmented control, input | hover / focus | background, border, colour, box-shadow | 150ms | ease | same |
| Table row | hover (fine pointer only) | background | 150ms | ease | same |
| Speaker indicator colour | state change | color | 220ms | ease | same |
| Speaker bars — examiner speaking | AI_SPEAKING | transform scaleY 0.6→2, 4 bars, 120ms stagger, alternate loop | 900ms | cubic-bezier(0.77, 0, 0.175, 1) | opacity pulse 1600ms |
| Speaker bars — student speaking | USER_SPEAKING, mic level | transform scaleY from `--level` | 220ms | cubic-bezier(0.23, 1, 0.32, 1) | static bars |
| Speaker bars — thinking | THINKING | opacity 0.35→1 alternate | 1200ms | ease-in-out | opacity 1600ms |
| Question text | new question | out: opacity + translateY(-4px); in: opacity + translateY(6px) | 220ms | cubic-bezier(0.23, 1, 0.32, 1) | opacity only |
| Partial → committed answer | STT commit | color ink-2 → ink | 150ms | ease | same |
| Time track | each second | transform scaleX | 1000ms | linear | no transition |
| Score override dialog | open/close | opacity + scale 0.96→1, backdrop fade | 240ms | cubic-bezier(0.23, 1, 0.32, 1) | opacity only |

## Tokens added
`--ease-out`, `--ease-in-out`, `--dur-press` 120ms, `--dur-hover` 150ms, `--dur-state` 220ms, `--dur-overlay` 240ms.
