# v2 — motion (round 4, 2026-12-12)

Copy of v1 plus `motion.css`. Most things do not move. Motion explains state, never decorates.
Easing: `--ease-out` cubic-bezier(.22, 1, .36, 1) (ease-out-quint); `--ease-in-out` cubic-bezier(.65, 0, .35, 1).
Durations: `--t-fast` 150ms, `--t` 240ms, `--t-slow` 520ms.

| Element | Trigger | Property | Duration | Easing | Reduced motion |
| --- | --- | --- | --- | --- | --- |
| Page heading, sub, lede, metric strip, report verdict, slot band | page load | opacity 0→1, translateY 8px→0, staggered 40ms | 420ms | ease-out | shown at rest |
| Topic unit chart rows | page load | clip-path wipe left→right, rows staggered 60ms | 700ms | ease-out | shown at rest |
| Score histogram bars | page load | scaleY 0→1 from axis, 30ms stagger; median label rises after | 520ms | ease-out | shown at rest |
| "Interviewing now" marker (strip, status tag) | always, only while live | expanding ring 0→9px, fading | 2s loop | ease-out | static dot |
| Buttons | hover / press | background; scale .98 on press | 150ms / 90ms | ease-out | colour only |
| Nav items, sidebar items, segmented control | hover / select | background, shadow | 150ms | ease-out | instant |
| Student name in tables | row link hover | colour → forest | 150ms | ease-out | instant |
| Inputs | focus | border colour + 3px forest-tint ring | 150ms | ease-out | instant |
| Change-mark form, transcript | open | opacity + translateY 8px | 240ms | ease-out | instant |
| Spinner | while waiting | rotate 360° | 900ms loop | linear | slow opacity fade 1.6s |
| Live: examiner voice bars | examiner speaking | scaleY .45↔1, bars offset | 900ms loop | ease-in-out | bars static |
| Live: voice ring | student's turn (listening) | ring 0↔8px forest-tint | 1.6s loop | ease-in-out | static ring |
| Live: thinking dots | examiner thinking | opacity .3↔1, staggered 150ms | 1.1s loop | ease-in-out | static dots |
| Live: question text | new examiner question | opacity + translateY 8px | 360ms | ease-out | instant |
| Live: answer area | student's turn starts | top rule → forest | 240ms | ease-out | instant |
