# Application tests

Use host Node 24.19.0: `npm run test:unit`, `npm run test:integration`, and
`npm run typecheck`. Engine tests use `node --test` on erasable TypeScript.

Integration tests use synthetic SQLite migration/CAS/publication fixtures and
real local Windows named-pipe/ACL/headless-process checks. Passing tests remove
their own temporary profiles outside the checkout. The headless test prints
sanitized database/ID evidence before cleanup.

Tests perform no inference, school access, credential onboarding or school
writes. `smoke:free` is a separate LIVE_BLOCKED placeholder. No desktop E2E or
real academic deliverable is claimed. Developer bootstrap tests remain separate
in `superpowers-bootstrap.test.mjs`; their historical Windows symlink failure
has not been fixed by M1-01.
