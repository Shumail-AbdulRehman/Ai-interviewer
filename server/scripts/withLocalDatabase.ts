/** Runs the API or the worker with the local database instead of the one in .env: tsx scripts/withLocalDatabase.ts api|worker */
import { localSettings } from "./localAddress.js";

const entries = { api: "../src/index.js", worker: "../src/jobs/worker.js" };
const entry = entries[process.argv[2] as keyof typeof entries];
if (!entry) throw new Error("Say what to run: api or worker.");
// Set before the app is loaded. Loading .env does not replace a value that is already there.
Object.assign(process.env, localSettings());
console.log("Using the local database. The live one is not touched.");
await import(entry);
