# Model ids used in spec `**Model:**` lines (2026-12-10)

Taken from the plan-project skill's tier table, which records a check against the providers' model pages on
2026-12-08 (two days before this plan). Not re-fetched in this session; the Anthropic ids match the ids this
session's own environment lists (claude-opus-5-5, claude-sonnet-5-5, claude-haiku-5-5).

| Tier | Anthropic | OpenAI | Google |
| --- | --- | --- | --- |
| Heavy | claude-opus-5-5 | gpt-6.2-astra | gemini-3.1-pro-preview |
| Standard | claude-sonnet-5-5 | gpt-6.2-sol | gemini-3.8-flash |
| Light | claude-haiku-5-5 | gpt-6-luna | gemini-3.5-flash-lite |

Sources: https://docs.claude.com/en/docs/about-claude/models , https://developers.openai.com/api/docs/models ,
https://ai.google.dev/gemini-api/docs/models (per the skill's 2026-12-08 check).

Runtime AI models inside the product (not the coding agents) are configured by env vars, see
`specs/ARCHITECTURE.md#configuration`. Current repo default is `gpt-5.6-luna` (`server/.env.example`).

## Specs 83–99 (2026-12-14)

Same ids as specs 45–77, not re-fetched from the provider pages for this set. The runner uses Codex `gpt-6.2-sol` for every
spec (user's rule): high effort for Heavy, medium otherwise. The live model inside the product is chosen by measurement in
specs 84 and 98, not here.

## Specs 100–119 (2026-12-15)

Same table as above, not fetched again. Claude Opus 5.5 builds this set at the user's request.
