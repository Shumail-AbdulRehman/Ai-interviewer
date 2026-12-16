# v3 — impeccable stage (2026-12-10)

Copied from v2, then critiqued and polished with impeccable (register: product). Context: root PRODUCT.md (older
viva spec, used for users/tone only) and root DESIGN.md (previous visual system, reference only: the user chose an
open redesign).

## Critique (before polish)
Deterministic detector: 0 findings on v2 copy. Design review found the problems below; most were introduced in v1/v2.

| # | Finding | Law | Fix in v3 |
| --- | --- | --- | --- |
| 1 | Wrong-answer quotes used a 2px coloured left border | absolute ban: side-stripe borders | Hanging-label rows "Asked / Said / Problem" in a hairline box |
| 2 | Em dashes in copy and titles | copy ban | Rewritten with commas, colons, "to" |
| 3 | "Class so far" big-number strip | hero-metric template | One summary sentence + 0–10 score distribution (scores < 5 in the not-understood colour) |
| 4 | Score override was a modal | "modal as first thought" | Inline form revealed inside the score panel; AI score stays on record |
| 5 | Serif numerals in table scores and figures | product: no display font in data | Scores in Satoshi tabular; serif kept for titles, student quotes, the report's headline score |
| 6 | 44px page titles; pure white surfaces | product type scale; tinted neutrals | 32px titles (scale 12/13/15/17/20/24/32); #fcfdfd surfaces |
| 7 | No loading/empty/error/reconnect/missed/leave states | product: every state | `states.html` |
| 8 | Gradebook not responsive; 40px controls | responsiveness, touch targets | Stacked labelled rows < 700px; 44px buttons and inputs |
| 9 | Fake disabled input for "Students" | mismatched control vocabulary | Plain text + "Change" link |
| 10 | Mobile page head squeezed title beside actions | layout | Stacks under 700px |

## Design health (Nielsen, after polish, honest)
| # | Heuristic | Score | Note |
| --- | --- | --- | --- |
| 1 | Visibility of system status | 3 | Live speaker state, preparing/marking notices; no per-turn latency feedback beyond "Thinking" |
| 2 | Match with real world | 4 | Gradebook, marks, slot, examiner language |
| 3 | User control and freedom | 3 | Override with cancel; leave confirmation; no undo after save |
| 4 | Consistency and standards | 3 | One control vocabulary; plan page edit flow not designed |
| 5 | Error prevention | 3 | Join window shown before it opens; leave warns |
| 6 | Recognition over recall | 3 | Weakest concept in the table row |
| 7 | Flexibility and efficiency | 2 | No keyboard next/previous student, no bulk export choices |
| 8 | Aesthetic and minimalist | 3 | Restrained; serif identity carries it |
| 9 | Error recovery | 3 | PDF error explains the fix; missed slot explains next step |
| 10 | Help and documentation | 3 | "What happens next", "How it works" |
| | **Total** | **30/40** | good |

## AI-slop verdict
No gradients, glass, emoji, sparkle icons, card grids, hero metrics or cream paper. Remaining risk: "academic means
serif" is a second-order category reflex; mitigated by limiting serif to quoted evidence and titles, with a cool
ledger palette instead of warm paper.

## Product decisions surfaced by the design (carried into specs)
- A dropped connection that does not return within 2 minutes is still marked on what was said (fixes the earlier
  "abandoned attempts get no evaluation" problem).
- "Leave and submit" ends and marks the interview.
- Missed slot: teacher gives a new slot (the only rescheduling path; student rescheduling is out of scope).
- Teacher score override keeps the AI score on record with a reason.

## Left for implementation
- Plan "Edit questions" flow is not designed (optional feature; reuse existing assignment editor patterns).
- Keyboard shortcuts for next/previous student (heuristic 7).
