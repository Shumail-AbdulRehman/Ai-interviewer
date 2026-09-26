# Database integration tests

These tests use a disposable PostgreSQL database and synthetic users. They never use the application's normal database URL. The runner skips with a visible reason when `TEST_DATABASE_URL` is unset. If it is set, its database name must contain a separate `test` marker and must differ from the database named by both `DATABASE_URL` and `DIRECT_URL`, including when those URLs use different pooler and direct hostnames.

From `server/`, set `TEST_DATABASE_URL` to a dedicated disposable database, then run:

```bash
npm run db:test:deploy
npm run test:integration
```

`db:test:deploy` applies repository migrations only to `TEST_DATABASE_URL`. The integration suite creates synthetic fixture rows, deletes those rows in a `finally` block, and leaves the database and migration history intact.

Current suite covers cross-account and removed-membership attempt reads; concurrent reservations and attempt numbering; slot consumption, submission locking, and reused ticket rejection; cross-teacher and out-of-snapshot download rejection; and duplicate completion producing one evaluation and one outbox event. A live test database is required to execute those assertions.
