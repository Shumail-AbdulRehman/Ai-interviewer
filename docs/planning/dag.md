# Dependency graph (raw)

Every edge is a consumption. Waves as computed by `validate-specs.py` (2026-12-10).

| Spec | Depends on | What it consumes |
| --- | --- | --- |
| 01 | 00 | decisions (providers, targets) |
| 02–07 | 00 | decisions only |
| 08 | 03 | topic guide schema, fixtures |
| 09 | 02 | `slotStartsAt` on grants |
| 10 | 03 | verdict/move enums, guide types |
| 11 | 03 | live header contract |
| 12 | 02, 03 | evaluation columns; marking schema, scoring, quotes |
| 13 | 04 | tokens, fonts |
| 14 | 02, 06 | PreparedAudio table; TTS synthesize |
| 15 | 03, 09 | DTOs, queue names; `capacity` |
| 16 | 02, 03 | schema fields; DTOs, marking schema |
| 17 | 03, 09 | DTOs; grant/slot window |
| 18 | 03, 09 | DTOs, quotes, move labels, `VIVA_MARK_EVENT`; `nextFreeSlot` |
| 19 | 08, 14, 15 | guide generator; audio prep; prepare status fields and enqueue contract (09 via 15) |
| 20 | 14 | clip map; TTS stream (06 via 14) |
| 21 | 12 | `markAttempt` |
| 22 | 01, 05, 10, 11, 20, 21 | measured defaults; turn commits; policy; judge; voice output; `completeAttempt` |
| 23 | 16, 17, 18, 19, 22 | routers and job handlers to mount/register (15, 21 implied) |
| 24 | 07 | join API, protocol types |
| 25–30 | 07, 13 | API layer; shell + components |
| 31 | 13, 24 | components; `useVivaVoice` |
| 32 | 25–31 | pages to route |
| 33 | 01–32 | everything |
| 34 | 00–33 | everything |

Critical path: 00 → 03 → 12 → 21 → 22 → 23 → 33 → 34 (8 waves). Widest wave: W3 with 12 specs.

Parallel-safety fixes made during planning:
- `client/src/components/viva/` split: spec 13 owns `ui/`; specs 28 and 31 own their feature components beside it.
- Outbox: spec 18 writes outbox rows with a constant from spec 03; spec 21 alone owns `outboxDispatcher.ts`;
  nobody edits `evaluationOutbox.service.ts` until spec 23 deletes or keeps it.
- Spec 32 and 33 edit `client/src/index.css` / `client/package.json` (owned by 04) only after 04 is Done (ancestor).

# Conversational interview, specs 83–99 (2026-12-14)

| Spec | Depends on | Consumes |
| --- | --- | --- |
| 84 | 83 | 83: which waits and settings to measure |
| 85 | 83 | 83: statuses, reply parts, default waits |
| 86 | 83 | 83: fallback order needs a follow-up per point |
| 87 | 83 | 83: readable captions, unfinished-word rule |
| 88 | 84, 85, 87 | 84: measured behaviour · 85: settings, end reasons · 87: filler and joining words |
| 89 | 84, 85 | 84: keep-alive and language results · 85: language setting |
| 90 | 85 | 85: coverage contract |
| 91 | 85 | 85: coverage and reply parts |
| 92 | 85 | 85: topic-end reason, question target |
| 93 | 90 | 90: targets and topic-end reasons |
| 94 | 91 | 91: prompt and wording checks |
| 95 | 88, 89 | 87 (through 88): captions · 88: controller · 89: connection |
| 96 | 86, 93, 94, 95 | 86: prepared clips · 93: decisions · 94: reply stream · 95: listening session |
| 97 | 95 | 95: server ends answers, so the button can go |
| 98 | 96 | 96: the finished conversation |
| 99 | 92, 97, 98 | 92, 97, 98: everything user-visible |

Critical path inside the set: 83 → 84 → 88 → 95 → 96 → 98 → 99 (7 of 17). Widest wave: 5.

Shared existing files, checked wave by wave so no two specs in a wave edit the same one:

| File | Edited by | Waves |
| --- | --- | --- |
| `live/session.ts`, `session.default.ts`, `vivaSession.test.ts` | 93 (length expectations in the test only), 95, 96 | 25, 25, 26 |
| `config/env.ts`, `.env.example` | 85, 98 | 23, 27 |
| `live/speculativeJudge.ts` | 94 | 25 |
| `elevenLabsRealtimeStt.service.ts` | 89, 98 | 24, 27 |
| `live/judgePrompt.ts` | 98 (91 only imports from it) | 27 |

93 and 95 both touch `vivaSession.test.ts` in wave 25. The Codex runner works one spec at a time, so this is safe there. If
the set is ever run in parallel, run 93 before 95.

## Round 5, specs 100–119 (2026-12-15)

- 100 (Round 5 design decisions) after 99
- 101 (Tokens, font and component styles) after 100
- 102 (Course summaries for the teacher (server)) after 100
- 103 (Course routes and client contract) after 102
- 104 (Charts and shared parts) after 101
- 105 (Course sidebar and phone header) after 103, 104
- 106 (All courses) after 103, 104
- 107 (Course overview) after 103, 104
- 108 (Assignments page) after 103, 104
- 109 (Students page with marks) after 103, 104
- 110 (Results of one assignment) after 104
- 111 (Student report and full transcript) after 104
- 112 (New assignment, preparation and topics) after 104
- 113 (Student home) after 103, 104
- 114 (Student course page) after 113
- 115 (Get ready page) after 103, 104
- 116 (Live interview) after 115
- 117 (Sign in, joining and new course) after 105
- 118 (Round 5 browser flows) after 100-117
- 119 (Round 5 verification pass) after 100-118

Edges: pages need the parts (104) and, for course data, the contract (103). The contract mirrors the endpoints (102). 114 reuses the model of 113. 116 is reached through 115. 117 wires the router after the sidebar.

- 120 (Interview recording decisions) after 119
- 121 (Recording table and settings) after 120
- 122 (Interview recorder) after 120
- 123 (Record live interviews) after 121, 122
- 124 (Recording API and automatic deletion) after 121
- 125 (Listen in the student report) after 124
- 126 (Tell students they are recorded) after 121
- 127 (Local trial database) after 121
- 128 (Recording browser flows) after 120-127
- 129 (Recording verification pass) after 120-128

Edges: 123 and 124 need the table (121); 123 needs the recorder (122); 125 needs the endpoints (124); 126 needs the settings (121); 127 needs the migration (121).

- 130 (Decisions for continuing after a lost connection) after 129
- 131 (Offline rules and data) after 130
- 132 (Room for students who return together) after 130
- 133 (Save each disconnection) after 131
- 134 (End and mark at the limit) after 131
- 135 (Disconnections in the server's answers) after 131
- 136 (The browser reconnects by itself) after 131
- 137 (Stop the interview clock while offline) after 133
- 138 (What the student sees) after 135, 136
- 139 (What the teacher sees) after 134, 135
- 140 (Rejoin browser flows) after 130-139
- 141 (Rejoin verification pass) after 130-140

Edges: 133, 134, 135 and 136 need the rules and the message contract (131); 137 needs the stored disconnections in the claim (133); 138 needs the limits in the account answer (135) and the connection state (136); 139 needs the reason (134) and the report fields (135). Files edited in one wave do not overlap; 133 and 137 share the live session, so they are in different waves.

- 142 (Decisions for a more conversational examiner) after 141
- 143 (Contracts and settings for the new style) after 142
- 144 (Check for one short question) after 142
- 145 (Different questions for each student) after 142
- 146 (Recognise by meaning that a student did not understand) after 142
- 147 (The same question in easier words) after 143, 144, 145
- 148 (The examiner talks more naturally) after 144, 145
- 149 (Easier prepared questions, and more of them) after 144
- 150 (Three steps before moving on) after 143
- 151 (Up to 15 minutes when it is needed) after 150
- 152 (Slower voice and moving end time in the browser) after 143
- 153 (Friendly short lines) after 142
- 154 (Use it all in the live interview) after 146, 147, 148, 151, 153
- 155 (Browser flows for the new style) after 142-154
- 156 (Verification pass for the new style) after 142-155

Edges: 147 stores its step (143), checks its line (144) and takes its setting (145). 148 uses the check (144) and the kinds of follow-up (145). 149 uses the check (144). 150 stores the step (143). 151 follows 150 because both edit the policy. 152 reads the new fields (143). 154 is the only spec that edits the live session after 143, so it waits for everything it wires in, including the lines of 153.

Waves: K1 143–146, 153 · K2 147–150, 152 · K3 151 · K4 154 · K5 155 · K6 156.
