# Local academic agent

The background engine: storage, recovery, document creation, checks and the OpenCode worker, on Node **24.19.0** with
`node:sqlite`. It does not start AI jobs by itself yet and has no school access. See
[BUILD_STATUS](../../docs/BUILD_STATUS.md).

From the checkout with a dedicated directory outside the installation:

```powershell
npm run dev -- --profile-root "$env:LOCALAPPDATA\AcademicAgent-dev-synthetic"
```

Startup acquires the named-pipe singleton, verifies private Windows ACLs, migrates
SQLite, fences interrupted attempts, reconciles files and replaces the private
`endpoint.json`. Ctrl+C or authenticated `engine.stop` closes it; interrupted work
is fenced on relaunch. Developer tooling is not loaded by the engine.

Newline-delimited JSON uses mutual HMAC proofs before queries. The 24-hour
per-launch token stays off the pipe. Operations: `ping`, `project.create`,
`revision.create`, `work.enqueue`, `work.get`, `attempt.claim`, `checkpoint.write`,
`checkpoint.get`, `engine.stop`, plus the read and control operations in
`src/transport/queries.ts`. Creation makes storage shells; source/requirement
records have internal typed APIs. Claiming does not execute a worker. There is no
generic SQL, shell, file-open, model or school operation.

Bounds: 16 KiB buffered frame, 5-second idle timeout and total handshake deadline, 64 frames/connection,
32 concurrent connections, 256 connections/minute, 16,384 distinct nonces/launch.
Expiry/nonce exhaustion fences active work, closes storage and releases the pipe
so a subsequent launch can issue a new token. No active token is rotated.
Profile ACL checks allow current user and SYSTEM only and refuse reparse/unsafe
child entries. Only an empty root is hardened; recognized existing profiles are
checked without rewriting ACLs. Streaming checks have a 60-second watchdog and
no fixed entry ceiling. The desktop app starts or attaches to the engine.

`npm run build` typechecks and creates `dist/engine` with the pinned host Node
binary, engine/contracts source, SQL migrations, manifest and `engine.cmd`.
Run `dist\engine\engine.cmd --profile-root "<absolute dedicated profile>"`.
The allowlisted layout excludes developer tooling and has no npm dependencies.
`engine-staging.test.ts` reruns authenticated IPC/reopen checks using the staged
binary and entry from an unrelated working directory. This is a development host
copy; the source and licenses of the Node binary must be verified before release (M4). See the [task note](../../docs/implementation/tasks/M1-01.md)
and [evidence](../../docs/implementation/evidence/M1-01-ipc-2026-10-29.md).
