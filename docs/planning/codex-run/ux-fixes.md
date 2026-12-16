# Viva fixes from live testing

2026-12-11

## Late enrollment

Classroom approval runs slot reconciliation after committing the membership. The worker also checks open published
assignments every 30 seconds, covering other activation paths and approvals that overlap preparation. The
`SCHEDULE` step reads the current roster. The scheduler creates missing participants and assigns slots in one
serializable transaction using the existing assignment/student uniqueness rule. Earlier roster selections and
existing grants are preserved. Late students use the remaining capacity in the published window.

Ran the targeted backfill once from `server`.

```sh
npx tsx scripts/backfillVivaStudentSlots.ts cmxj6lnpp0003d2hlbcjtww6u
```

The script scheduled one student on one assignment with zero failures. A read through the production student
interview service returned one upcoming interview for the target at **12 December 2026, 22:48 PKT**.

## Teacher invitations

The Students nav opens the roster with pending approvals and an **Invite students** action. Generating a link
confirms replacement, uses the existing join-code rotation endpoint, and copies the result. A selectable field
provides a fallback when clipboard access fails. The assignment form, preparation, results, and topics pages link
to the roster when their student count is zero.

## Preparation recovery

Automatic retries show a status notice and the safe guide validation reason when available. A successful
checkpoint clears the retry detail. Terminal failure shows the manual retry from the saved checkpoint.

The worker updates the existing pg-boss queue to a 480-second active limit and a 60-second heartbeat, refreshed
every 30 seconds. The heartbeat can detect a stopped worker before expiry and a healthy delivery can continue
through the roughly 75-second guide step. A separate sweep makes preparations with no remaining runnable job
retryable. The live queue reported the new timeout and heartbeat values. Recovery was exercised with simulated
expired and lost deliveries in unit tests.

## Verification

| Package | Check | Result |
| --- | --- | --- |
| Server | `npm run typecheck` | Passed |
| Server | `npm test` | 319 passed |
| Server | `npm run build` | Passed |
| Client | `npx tsc -b` | Passed |
| Client | `npm run lint` | 0 errors, 17 existing warnings |
| Client | `npm test` | 102 passed |
| Client | `npm run build` | Passed with the existing Vite chunk-size warning |
| Client | `npx playwright test` | 37 passed, 1 existing skip for live topic progress |

All visual baselines matched. No migration was needed. The live database check covered the targeted backfill and
queue settings. Browser tests used mocked HTTP and WebSocket services. Git issue and PR steps were skipped because
the repository has no remote and this run requested workspace changes only.
