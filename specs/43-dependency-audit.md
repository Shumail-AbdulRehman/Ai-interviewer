# Spec 43 — Review dependency audit findings

**Status:** Done
**Depends on:** 33
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `specs/inventory/43-dependency-audit.md`
**Reuses:** `client/package.json`, `client/package-lock.json`, `server/package.json`, `server/package-lock.json`

## Goal

Triage the advisories reported by both clean installs and apply compatible dependency updates. Spec 34's
install output included one critical advisory in each package.

## Scope

- Review npm audit findings for the checked-in lockfiles, including runtime and tooling dependency paths.
- This spec may edit the referenced manifests and lockfiles to apply compatible updates. Record unresolved
  advisories with their dependency paths and reasons.

## Explicit non-scope

- Runtime configuration stays with spec 23 and the legacy CV flow with spec 00. Keep the existing feature set.

## Steps

1. Capture separate runtime-only and complete audit counts.
2. Apply compatible updates and compare the clean-install audit results.
3. Run the existing offline checks on the updated dependency set.

## Done when

- [x] Audit findings have an updated dependency path or a recorded disposition. [static]
- [x] Clean installs, both unit suites, typechecks and builds pass. Client lint passes. [static]

## Log

- **2026-12-11** — Audited the starting lockfiles, applied compatible updates, and repeated `npm audit --json`
  and `npm audit --omit=dev --json` after `npm ci` with Node 24.14.1 and npm 11.11.0. The counts include npm's
  findings on parent packages. The production-tree report follows npm dependency groups and peer dependencies,
  so it includes tooling such as the client's shadcn CLI and Vite peer and the server's Prisma CLI peer.

| Package | Audit | Before | After |
| --- | --- | --- | --- |
| Client | Complete | 34 (1 low, 12 moderate, 16 high, 5 critical) | 0 |
| Client | Production tree | 33 (12 moderate, 16 high, 5 critical) | 0 |
| Server | Complete | 20 (5 moderate, 11 high, 4 critical) | 0 |
| Server | Production tree | 20 (5 moderate, 11 high, 4 critical) | 0 |

| Package and dependency path | Disposition |
| --- | --- |
| Client `react-router-dom → react-router` | Updated both to 7.18.7. |
| Client `axios → follow-redirects` | Updated the Node adapter dependency to 1.16.3. |
| Client `@tailwindcss/vite → vite → postcss → source-map-js`, `@tailwindcss/vite → @tailwindcss/node → source-map-js`, and `@vitejs/plugin-react → vite` | Updated Vite to 8.4.2, PostCSS to 8.5.34, and `source-map-js` to 1.3.0. The shadcn CLI also uses the patched PostCSS. |
| Client `shadcn → @modelcontextprotocol/sdk → @hono/node-server / hono / express-rate-limit / express → body-parser / qs` | Updated shadcn to 4.24.1, which uses `@modelcontextprotocol/server` 2.5.0. The old SDK and its affected HTTP stack left the lockfile. The update also removed `zod-to-json-schema` and resolved Zod 4.6.7. |
| Client `shadcn → @dotenvx/dotenvx → conf → ajv / ajv-formats → fast-uri` | Resolved `fast-uri` 3.1.9. The former SDK's `ajv-formats` copy left the lockfile. |
| Client `shadcn → execa → cross-spawn` and `shadcn → @dotenvx/dotenvx → execa / systeminformation / undici` | Resolved `cross-spawn` 7.1.2, `systeminformation` 5.33.33, and `undici` 7.30.5. |
| Client `shadcn → socks → ip-address` and `shadcn → ts-morph → @ts-morph/common → minimatch` | Resolved `ip-address` 10.7.7 and `minimatch` 11.0.12 through the updated CLI tree. |
| Server `express → body-parser / qs` and `multer` | Resolved Express 5.3.0, `body-parser` 2.4.0, `qs` 6.17.2, and Multer 2.5.0. |
| Server `ws`, `@google/genai → ws`, `openai → ws / zod`, and `zod` | Resolved the shared WebSocket package to 8.23.2 and Zod to 4.6.7. |
| Server `@prisma/client → prisma` (peer), `prisma → mysql2`, and `prisma → @prisma/config → deepmerge-ts / effect` | Kept the Prisma CLI, client, and PostgreSQL adapter aligned at 7.10.1. That release supplies `mysql2` 3.24.4 and `deepmerge-ts` 8.0.2. Config 7.10.1 still pins Effect 3.20.0, so the server manifest overrides Effect to 3.22.6 for that config version. The npm suggestion was a Prisma 6 downgrade. |
| Server `prisma → @prisma/dev → foreground-child → cross-spawn` and `prisma → @prisma/dev → @prisma/streams-local → ajv → fast-uri` | Resolved `cross-spawn` 7.1.2 and `fast-uri` 3.1.9 for the CLI tree. |

Both clean installs passed and all four final audit reports returned zero findings. The server install passed
on retry after a registry connection reset. Prisma generation and build used a writable temporary engine cache
and a placeholder database URL. Both typechecks and builds passed. All 308 server and 99 client unit tests
passed with zero failures or skips. Client lint passed with zero errors and the 17 existing warnings recorded
in spec 42. The installed shadcn CLI reported version 4.24.1. The client build emitted its bundle-size warning.
No focused unit tests or requirements-tagged checks were specified. The spec validator reported zero errors.
GitHub issue and PR steps were skipped because the repository has no remote.
