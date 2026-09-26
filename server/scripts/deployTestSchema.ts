import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { prepareTestDatabase } from "../tests/integration/testDatabase.js";

const database = prepareTestDatabase();
if (!database.ready) throw new Error(database.reason);
const prismaCli = join(process.cwd(), "node_modules", ".bin", "prisma");
const result = spawnSync(prismaCli, ["migrate", "deploy"], { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: database.url, DIRECT_URL: database.url }, stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
