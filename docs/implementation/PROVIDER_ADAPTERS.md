# Adding a provider

Implement the Provider contract in apps/agent/src/workers/shared/providers.ts.
Build adapters inside the trusted engine. Only pass a bound prompt function to
the writer and reviewer. The OpenCode adapter and tools/smoke/free-artifact.ts
demonstrate this separation.

1. Detect the supported interface without sending coursework. Verify its version,
   sign-in, account, tools, context capacity, cost and applicable data terms.
   Use workerEnvironment for subprocesses. Pin the executable and arguments,
   avoid a shell and supply private directories and explicit credentials only.
2. Return readiness from inspect. Supply only the student's enabled IDs in priority
   order to chooseProvider. An eligible result is a selection, never an authorization.
   Metered providers remain disabled until a durable budget mechanism exists.
3. Bind an approved route to the exact account, model, input scope and packet.
   Recheck it on each dispatch. Fail closed on stale evidence. Never send a previous
   provider's packet to another provider without issuing a fresh grant.
4. Honor abort, terminate owned processes, validate responses, and record a
   sanitized audit. Avoid logging prompts, documents, secrets or raw provider errors.
5. Extend tests/unit/providers.test.ts and tests/integration/provider-contract.test.ts.
   Exercise revocation, stale replies, unknown terms and costs, and malformed output.
   Live runs require separate authorization and evidence.
