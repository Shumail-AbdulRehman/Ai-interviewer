# Scripted interview scenario evaluation

The fixture uses one three-topic hash-table guide. All 40 scenarios run with an English examiner, and 12 also
run in `urdu_mix` with Roman Urdu examiner speech. Inputs cover English, Roman Urdu, Urdu script, and mixed
speech. The runner feeds committed text through the production session, intent matcher, policy, and streamed
judge. The speech adapter records the words sent for playback and acknowledges each clip locally.

## Run the evaluation

Set `OPENAI_API_KEY` in the environment or in `server/.env`. The CLI uses the production judge's model and
timeout configuration. The speech and transcript adapters run locally.

```sh
cd server
node --import tsx scripts/interviewScenarios.ts --max-calls 80
```

The call cap defaults to 80. An exchange that needs a call after the cap is reached is listed as skipped,
as are dependent exchanges in that scenario. The command updates the Results section below and exits with a
failure status if the run is incomplete or fewer than 90% of evaluated exchanges pass. Each exchange must
pass all applicable checks to count. Recognized requests exercise the live zero-call path.

The checks cover the intent, action, verdict, prepared or generated response, language, 25-word limit,
verbatim replay, and absence of fallback. Generated questions also use the production neutrality and
self-containment checks and must mention the fixture's concept where specified. These wording checks are
lexical. The report includes the transcript and stream error codes so a reviewer can examine meaning,
implicit hints, or a rephrase that changes the ask. Rejected provider output appears through its error code.

To run the same checks with a fake OpenAI stream:

```sh
cd server
node --import tsx --test tests/interviewScenarios.test.ts
```

## Results

Deferred: needs OpenAI API key.
