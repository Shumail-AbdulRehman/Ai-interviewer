/** Starts PostgreSQL for trying things on this computer, brings it up to date and keeps it running: npm run db:local */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";
import { localDatabase, localSettings } from "./localAddress.js";

const folder = fileURLToPath(new URL("../.local-db", import.meta.url));
const { host, port, user, password, name } = localDatabase;
const server = new EmbeddedPostgres({
  databaseDir: folder, port, user, password, persistent: true,
  postgresFlags: ["-c", `listen_addresses=${host}`],
  onLog() {}, onError(message) { if (message) console.error(String(message)); },
});

if (!existsSync(`${folder}/PG_VERSION`)) await server.initialise();
await server.start();
const client = server.getPgClient("postgres", host);
await client.connect();
const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
await client.end();
if (!rowCount) await server.createDatabase(name);

const migrated = spawnSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit", env: { ...process.env, ...localSettings() } });
if (migrated.status !== 0) {
  await server.stop();
  process.exit(1);
}
console.log(`Local database ready on ${host}:${port}. Press Ctrl+C to stop it. Its data stays in server/.local-db.`);
