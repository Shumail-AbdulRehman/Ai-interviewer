/**
 * Pack the API and the worker into a few files for a small server: node scripts/bundle.mjs
 * Only pdf-parse stays a normal package, because it loads its own files. Everything else is inside the bundle.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { build } from "esbuild";

const out = new URL("../bundle/", import.meta.url);
const { dependencies, engines } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await build({
  absWorkingDir: new URL("..", import.meta.url).pathname,
  entryPoints: { index: "src/index.ts", worker: "src/jobs/worker.ts" },
  outdir: "bundle", outExtension: { ".js": ".mjs" },
  bundle: true, splitting: true, platform: "node", format: "esm", target: "node22",
  external: ["pdf-parse", "pg-native"],
  banner: { js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);' },
  logLevel: "warning",
});
await writeFile(new URL("package.json", out), `${JSON.stringify({ name: "viva-server", private: true, type: "module", engines, dependencies: { "pdf-parse": dependencies["pdf-parse"] } }, null, 2)}\n`);
