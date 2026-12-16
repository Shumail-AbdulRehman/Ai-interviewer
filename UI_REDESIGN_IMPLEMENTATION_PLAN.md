# Current UI implementation reference — viva platform

Updated 2026-09-26. The previous 36-task redesign handoff is archived at [docs/archive/UI_REDESIGN_IMPLEMENTATION_PLAN_2026-09-26_pre_viva.md](docs/archive/UI_REDESIGN_IMPLEMENTATION_PLAN_2026-09-26_pre_viva.md). Its student solution and heavy rubric workflows are superseded.

Use [DESIGN.md](DESIGN.md) for the retained academic visual system and [PRODUCT.md](PRODUCT.md) for behavior. Current UI scope:

- Preserve authentication, classroom directory, join requests and roster.
- Simplify assignment editing to PDF, instructions, start deadline, durations and assessment objectives.
- Replace submission actions with direct preflight/start/resume/result eligibility.
- Keep focused voice states, playback gating, recovery and abandonment confirmation.
- Show student score out of 100, objective scores out of 4 and concise feedback.
- Show teacher scores, evidence-linked answers/questions, full transcript and retake controls.
- Keep responsive registers/documents, keyboard access, mixed-language layout and explicit loading/error states.

Acceptance: no upload-solution route or repository field in the active product, no weights/tracks/rubric paragraphs in the editor, no fabricated numeric score for legacy results, no unauthorized cross-user results. Validate mobile/desktop and accessibility through configured browser tests. Actual provider/audio checks remain separate.

Recorded test outcomes are in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) and [docs/VIVA_REFACTOR_REPORT.md](docs/VIVA_REFACTOR_REPORT.md).
