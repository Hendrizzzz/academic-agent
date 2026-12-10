# Tests

Use Node 24.19.0. Current results are in [BUILD_STATUS](../docs/BUILD_STATUS.md).

| Command | Covers |
|---|---|
| `npm run typecheck` | Types in the engine and the desktop app |
| `npm run test:unit` | Rules and checks, including the locked-specification check |
| `npm run test:integration` | Storage, recovery, engine connection, document creation and simulated AI workers |
| `npm run test:e2e` | Builds and opens the real desktop app |

- **No test calls a real AI model, signs in or contacts a school.** AI replies are simulated and must be labeled that way.
- Tests use made-up or public sample data, in temporary folders outside the repository.
- Tests that render documents are skipped if LibreOffice is not installed.
- Live runs are separate and need permission; see the [live run guide](../docs/implementation/LIVE_RUN_RUNBOOK.md).
- `superpowers-bootstrap.test.mjs` covers developer tooling and is not part of the commands above.
