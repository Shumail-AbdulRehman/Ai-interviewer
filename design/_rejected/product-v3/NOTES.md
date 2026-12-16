# v3 (impeccable), round 3, 2026-12-10
Copy of v2, critiqued and polished (register: product).

| Finding | Fix |
| --- | --- |
| Instrument Sans flagged as an overused face | Hanken Grotesk: plain, professional grotesk with good figures |
| 9px "PDF" label on file icons | 11px |
| Topic page skipped heading levels | h1 → h2 (topic) → h3 (lists) |
| Students table topic squares were in a different order than the topic list | Both now weakest class topic first |
| Section headers crushed on phones | Stack under 680px |

Detector: only `cramped-padding` on cards that wrap tables/lists (their rows carry 12 to 24px padding). Accepted as
false positives; scoped ignore in `.impeccable/config.json`.

Nielsen (honest): status 4, real-world 4, control 3, consistency 4, error prevention 3, recognition 4, efficiency 3,
minimalist 4, recovery 4, help 3. Total 36/40.
Left for implementation: keyboard next/previous student, bulk "give new slot".
