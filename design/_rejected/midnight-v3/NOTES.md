# v3 (impeccable stage), Midnight studio, 2026-12-10

Copy of v2, critiqued and polished (register: product).

| Finding | Fix |
| --- | --- |
| Four identical stat tiles on results (hero-metric / identical-card pattern) | One status strip: segmented progress (marked, live, upcoming, missed), median, need-support with a link to those students |
| Score override needed a place that is not a modal | Inline form inside the score panel, AI score kept on record, focus managed |
| `--text-3` at 4.3:1 on raised surfaces | Raised to #95a2b8 (passes AA everywhere) |
| Mobile status strip | Stacks: progress full width, median and support side by side |

Detector: 2 `cramped-padding` flags on `.table-wrap`, which are false positives (the table cells carry their own 16px padding).

Nielsen (honest): visibility 4, real-world match 4, control 3, consistency 4, error prevention 3, recognition 4,
efficiency 3, minimalist 3, recovery 3, help 3. Total 34/40.

Left for implementation: keyboard next/previous student; plan "Edit questions" flow.
