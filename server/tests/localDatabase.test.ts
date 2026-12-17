import assert from "node:assert/strict";
import { test } from "node:test";
import { localDatabaseUrl, localSettings, requireLocal } from "../scripts/localAddress.js";

test("the local trial only accepts a database on this computer", () => {
  for (const url of [localDatabaseUrl(), "postgres://a:b@localhost:5432/x", "postgresql://a:b@[::1]:5432/x"]) assert.equal(requireLocal(url), url);
  for (const url of [
    "postgresql://a:b@db.example.supabase.co:5432/postgres", "postgresql://127.0.0.1:b@example.com/x", "postgresql://a:b@127.0.0.1.example.com/x",
    "postgresql://a:b@127.0.0.1/x?host=example.com", "https://127.0.0.1/x",
  ]) assert.throws(() => requireLocal(url), url);
});

test("all three database addresses point to it, with recording on and its own jobs", () => {
  const { DATABASE_URL, DIRECT_URL, QUEUE_DATABASE_URL, VIVA_RECORD_AUDIO, VIVA_WORKER_PREPARES } = localSettings();
  assert.deepEqual(new Set([DATABASE_URL, DIRECT_URL, QUEUE_DATABASE_URL]), new Set([localDatabaseUrl()]));
  assert.equal(VIVA_RECORD_AUDIO, "true");
  assert.equal(VIVA_WORKER_PREPARES, "true");
});
