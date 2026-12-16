# v2 (animate stage), 2026-12-10

Copy of v1 plus `motion.css`. Gate first: motion only where it tells the user something changed.

| What moves | Why | How |
| --- | --- | --- |
| Buttons press | Confirms the click | scale 0.97, 120 ms |
| Hover on nav, tabs, rows, inputs | Shows what is interactive | colour, 150 ms |
| Distribution bars, missed-concept tracks, stat bar, score ring | Data arriving reads as data | grow once from baseline, 600 to 900 ms, 30 ms stagger |
| Voice bars (live) | Who is speaking right now | loop only while audio plays; amber examiner, teal student, rest when idle |
| Thinking | The AI is preparing the next question | slow grey pulse, no spinner |
| Answer box, labels, progress | Turn changes | colour and opacity, 220 ms |
| Countdown seconds | Time is passing | small tick, 220 ms |
| Spinners | Background work | 800 ms linear |

Not animated on purpose: tables, concept cards, page layout, scores in the gradebook.
Reduced motion: everything collapses to 1 ms, voice bars hold still at 60%.
