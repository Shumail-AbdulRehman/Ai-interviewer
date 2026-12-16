# v2: motion (round 5, 2026-12-15)

Copy of v1 plus `motion.css`. One authored moment: the blue half slides across when the turn changes. Pages don't animate in, and data never moves.

`--e-out` cubic-bezier(.23, 1, .32, 1). `--e-io` cubic-bezier(.77, 0, .175, 1). `--d1` 140ms, `--d2` 200ms, `--d3` 420ms.

| Element | Trigger | Property | Duration | Easing | Reduced motion |
| --- | --- | --- | --- | --- | --- |
| Live: blue half | turn changes | translateX 100% on a laptop, translateY 100% on a phone | 420ms | e-io | jumps, colour still fades |
| Live: text and buttons | turn changes | colour, border | 240ms | ease | same |
| Live: blue half | examiner thinking | background to blue-tint | 240ms | ease | same |
| Live: voice bars | someone speaking | scaleY, uneven durations. In the app, the You bars follow the real microphone level | 640 to 900ms loop | ease-in-out | static bars |
| Live: thinking dots | examiner thinking | opacity | 1.2s loop | ease-in-out | static dots |
| Get ready: level bars | microphone on | scaleY, follows the real level in the app | live | ease-in-out | static bars in this prototype |
| Get ready: tick | step done | colour, tick opacity and scale .8 to 1 | 200ms | e-out | opacity only |
| Buttons | press | scale .97 | 140ms | e-out | none |
| Buttons, inputs, nav, table rows | hover, focus | background, border, colour | 140ms | ease | same |
| Account menu | open | opacity, scale .96 to 1 from top right | 200ms | e-out | opacity only |
| Change mark form, join confirmation | open | opacity, translateY -6px | 200ms | e-out | opacity only |

Left still on purpose: page load, charts, tabs, keyboard actions. The 420ms slide is longer than the usual 300ms because it crosses half the screen and tells the student to start talking.
