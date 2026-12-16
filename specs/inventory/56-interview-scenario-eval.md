### `viva-interview-scenario-runner`
`server/scripts/interviewScenarios.ts` — Runs scripted text through the live viva session and judge with a call cap, checks the spoken responses, and renders the exchange report.
**Use instead of:** writing a separate conversation harness, prompt, or release report for the same examiner scenarios.
**Added by:** spec 56.

### `viva-interview-scenario-fixtures`
`server/tests/fixtures/interviewScenarios.json` and `server/tests/interviewScenarios.test.ts` — Provide a bilingual hash-table guide and scripted multilingual turns, and run the evaluation against a fake OpenAI stream in the server unit suite.
**Use instead of:** calling a live provider to test the scenario evaluator and its failure reporting.
**Added by:** spec 56.

### `viva-interview-scenario-report`
`docs/research/interview-scenario-eval.md` — Documents the evaluation command and holds its latest pass/fail table and transcripts.
**Use instead of:** recording individual model checks by hand.
**Added by:** spec 56.
