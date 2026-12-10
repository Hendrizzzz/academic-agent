# P-01: Swappable AI providers

**State:** Ready. **Requested by:** the owner, 2026-12-10. **Depends on:** nothing. All six steps can be built and tested now.

## Goal

A student can use the AI they already have: only Claude, only Gemini, a mix such as Claude and ChatGPT, or OpenCode.
Switching takes a few clicks and no code or file editing. Adding a provider later means adding one adapter.

The owner prefers **Gemini as the first choice for now** and no longer wants ChatGPT web chat as the preferred route.
Those defaults change locked specifications, so they wait for the
[provider choice request](../spec-change-requests/2026-12-10-ai-provider-choice.md). Everything else here can proceed.

## Current design

- The writer (`workers/opencode/section-worker.ts`) and the reviewer (`artifacts/model-reviewer.ts`) each need only a
  `prompt(text, signal)` function. **This is the natural place to connect a provider.**
- Other code is still tied to OpenCode: `artifacts/pipeline.ts`, `artifacts/render.ts`, `documents/broker.ts` and
  `documents/packet.ts` import from `workers/opencode`.
- Nothing in the engine calls `prepareArtifact`. Only `tools/smoke/free-artifact.ts` does.
- **Bug:** `modelAccess` in `transport/queries.ts` looks for `provider`, but `workers/opencode/onboarding.ts` saves
  `providerId`. A stored OpenCode key therefore appears as "Not connected".

Paths are relative to `apps/agent/src`.

## Steps

1. **Separate shared code.** Move the runner, section worker and process control out of `workers/opencode` into a
   provider-neutral folder, with no change in behavior.
2. **Define the provider interface.** Cover detection, connection status, capabilities, cost status, data terms, sending a
   prompt and cancelling it. Keep the document permission checks and generalize the route check. Do not weaken either.
3. **Wrap OpenCode** as the first adapter, with its existing safety checks intact, and fix the bug above.
4. **Add adapters** for Gemini, Claude, and ChatGPT through Codex. Check each provider's current official documentation
   for supported non-interactive use, sign-in, usage limits, data terms and whether a third-party app may use it this way.
   Record the source and date. If a route is not permitted or supported, show it as unavailable with the reason.
5. **Save the student's choices:** which providers are on, their order, and an optional provider for each role (writing and
   checking). One provider must be enough for everything.
6. **Run jobs from the engine.** Pick up queued work, use the first eligible provider, and save progress. If a provider fails
   or reaches a limit, try the next enabled one. If none is left, wait and say why.

## Rules

- Treat AI output as untrusted. Workers get no file, shell, web or plugin access unless a task explicitly needs it.
- Use the provider's own sign-in. Never read, copy or store its tokens.
- Prevent accidental billing. For example, an API key in the environment can make a subscription tool charge per use, so
  remove such variables from the worker's environment.
- Never switch to a provider the student has not turned on, or to a paid route.
- Keep provider and model names out of shared code. Discover models or let the student choose.

## Done when

- `tests/unit/providers.test.ts` passes, including `single-provider-covers-all-roles`, `disabled-provider-never-called`,
  `unknown-cost-blocked`, `fallback-follows-user-order` and `billing-variables-removed`.
- `tests/integration/provider-switch.test.ts` passes, including `switch-keeps-completed-sections`,
  `no-provider-waits-with-reason`, `engine-runs-queued-work` and `stored-credential-shows-connected`.
- The existing unit and integration suites still pass.
- A short guide explains how to add a provider.

Use simulated provider programs in these tests. A real run belongs to [M1-07](M1-07.md) and needs the user to sign in.
