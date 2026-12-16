### `viva-generated-topic-guide-contract`
`server/src/viva/contracts/topicGuide.ts` — `generatedTopicGuideSchema` requires the three prepared-question fields on new model output, while `topicGuideSchema` also accepts legacy snapshots.
**Use instead of:** one strict provider schema for both newly generated guides and historical snapshots.
**Added by:** spec 49.

### `viva-prepared-question-prompt`
`server/src/viva/guide/guidePrompt.ts` and `server/src/viva/guide/generateTopicGuide.ts` — Build the script-aware v3 guide prompt and validate all four prepared question strings on generation and repair.
**Use instead of:** separate prompts or neutrality checks for each prepared question variant.
**Added by:** spec 49.

### `viva-prepared-topic-question-clips`
`server/src/viva/audio/preparedAudio.ts` — Prepares and loads each topic’s available variants under `topic_opener:<id>`, `topic_easier:<id>`, `topic_opener_en:<id>`, and `topic_easier_en:<id>` using the existing profile-specific cache.
**Use instead of:** separate synthesis or cache lookup for easier questions and English variants.
**Added by:** spec 49.

### `viva-prepared-question-tests`
`server/tests/vivaTopicGuide.test.ts` and `server/tests/vivaPrepareAssignment.test.ts` — Verify generation and snapshot compatibility, both script settings, repair, and the audio-preparation checkpoint handoff. Exercise bilingual synthesis, caching, and profile-filtered loading against the real store with fakes.
**Use instead of:** calling providers or a database for guide validation and prepared-clip retry coverage.
**Added by:** spec 49.
