# Design

| Round | Direction | Outcome |
| --- | --- | --- |
| 1 | "Examiner's ledger": light, serif + Satoshi | Rejected 2026-12-10: too white, disliked font, too simple (`_rejected/ledger-*`) |
| 2 | "Midnight studio": dark navy, amber, many colours | Rejected 2026-12-10: too dark, too many colours (`_rejected/midnight-*`) |
| 3 | Product-designer pass: light tinted, ink-first, one blue + red for meaning, Hanken Grotesk | **Current** |

Round 3 starts from [ux-framing.md](ux-framing.md) (users, jobs, principles, IA).

| Version | Stage | What changed |
| --- | --- | --- |
| [v1](v1/) | gpt-taste | Screens from the framing: attention-first home, topic-led class view, probing trail in reports |
| [v2](v2/) | animate | `motion.css`: data grows in once, examiner orb shows who's speaking, answer box lights on your turn |
| [v3](v3/) | impeccable | Font swap, legibility, heading order, consistent topic order, mobile headers |

Round 3 was approved on 2026-12-10, then rejected on 2026-12-12 ("looks generic/plain"). It is archived in `_rejected/product-v1..v3`.

## Round 4 (2026-12-12): round 3 rejected ("looks generic/plain")

Three directions of the class results screen, for the user to pick from: [directions/](directions/index.html).
- A · Prism (Stripe / Arc): colour frame + floating light sheet; ultramarine, rose, peach; Plus Jakarta Sans.
- B · Signal (Linear / Vercel): graphite monochrome + signal orange; Geist + Geist Mono; unit chart, shortcuts.
- C · Paper (Notion / Apple): warm paper, Bricolage Grotesque display + Figtree; forest, ochre, clay; written summary first.
Round 3 v1–v3 stay in place until the chosen direction replaces them (then moved to `_rejected/product-*`).
- 2026-12-12 user: "combine paper and signal" — Paper's content was centred with too many cards; Signal's text was
  too small to read. → D · Paper + Signal (`directions/d-paper-signal.html`): Paper colours and type, Signal's
  full-width sidebar layout, metrics strip and one-square-per-student chart; 15.5px body, no small mono labels,
  sections split by rules instead of cards (only the active sidebar item and the course switcher are raised).
- 2026-12-12 user picked background **Sage** (`directions/bg/`).
- Pipeline rerun for round 4: [v1](v1/) idea (direction D on sage, every screen), [v2](v2/) motion (`motion.css`,
  table in `v2/NOTES.md`), [v3](v3/) polish (mobile fixes, `v3/NOTES.md`). **Current: v3, awaiting approval.**

Round 4 was built, then rejected on 2026-12-15 ("looks normal", colours and font "look AI generated"). Archived in `_rejected/paper-signal-v1..v3`.

## Round 5 (2026-12-15): clean and sharp, deep blue

Inputs: brief.md, revision 4. Signature idea: the blue area is whoever has the floor. In the live interview the blue half moves between Examiner and You.
[v1](v1/) idea, [v2](v2/) motion, [v3](v3/) polish. Status: **v3 approved by the user on 2026-12-15. Current.** Includes the second pass (course sidebar, charts, student home).
