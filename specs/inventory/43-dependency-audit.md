### `viva-dependency-audit-results`
`specs/43-dependency-audit.md` — Records the complete and production-tree npm audit counts, dependency paths, dispositions, and clean-install checks for both packages.
**Use instead of:** relying on the install-time advisory counts from spec 34.
**Added by:** spec 43.

### `viva-audited-dependency-locks`
`client/package-lock.json`, `server/package-lock.json`, and `server/package.json` — Pin the audited dependency trees and scope the patched Effect version to Prisma config 7.10.1.
**Use instead of:** forcing a Prisma major-version change to clear a transitive advisory.
**Added by:** spec 43.
