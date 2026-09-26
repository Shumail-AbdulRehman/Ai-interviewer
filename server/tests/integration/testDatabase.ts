import "dotenv/config";
import { randomUUID } from "node:crypto";

/** Call before importing application modules: prisma.ts reads DATABASE_URL at import time. */
export function prepareTestDatabase(): { ready: true; url: string } | { ready: false; reason: string } {
  const value = process.env.TEST_DATABASE_URL;
  if (!value) return { ready: false, reason: "TEST_DATABASE_URL is unset; database integration tests skipped." };
  let parsed: URL;
  try { parsed = new URL(value); } catch { throw new Error("TEST_DATABASE_URL must be a PostgreSQL URL."); }
  if (!/^postgres(ql)?:$/.test(parsed.protocol)) throw new Error("TEST_DATABASE_URL must use PostgreSQL.");
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (!/(^test$|(^|[_-])test($|[_-])|(^|[_-])testing($|[_-]))/i.test(database)) {
    throw new Error("TEST_DATABASE_URL database name must contain a separate 'test' marker.");
  }
  for (const key of ["DATABASE_URL", "DIRECT_URL"]) {
    const configured = process.env[key];
    if (!configured) continue;
    try {
      const other = new URL(configured);
      const otherDatabase = decodeURIComponent(other.pathname.replace(/^\//, ""));
      // A matching database name is rejected even across pooler/direct hostnames.
      // This is intentionally stricter than matching host + schema alone.
      if (database.toLowerCase() === otherDatabase.toLowerCase()) throw new Error(`TEST_DATABASE_URL targets the same database as ${key}.`);
    } catch (error) {
      if (error instanceof Error && error.message.includes("targets the same database")) throw error;
    }
  }
  process.env.DATABASE_URL = value;
  process.env.DIRECT_URL = value;
  process.env.ASSIGNMENT_INTERVIEWS_ENABLED = "true";
  return { ready: true, url: value };
}

export const fixtureId = () => randomUUID();
