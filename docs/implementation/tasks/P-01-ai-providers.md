# P-01: Swappable AI providers

## Verification update 2026-12-12

b174cd0 adds a read-only Codex status check and an in-memory route restricted to the
fixed public report. The broker requires a scoped public grant, fresh account binding
and an issued route. The preflight returned PLAN_NOT_VERIFIED. No paid route, model
prompt, local download or account change was used. See [provider evidence](../subscription-adapters.md).
Next establish provider-enforced billing and tool restrictions before live testing.

## Earlier notes


## Local dispatch checkpoint 2026-12-12

46f4a73 and 6325d03 persist ordered provider preferences, role choices and versioned
settings. The app probes Claude and ChatGPT sign-in and Gemini CLI installation only.
9a07ba5 adds shared dispatch to the gated smoke tool. Three integration cases exercise
simulated adapters, including switching with distinct grants over the same sources,
revocation and unavailable routes. The fallback test writes a document but deliberately
omits a renderer. It does not establish final readiness or real provider compatibility.

The desktop engine has no verified binding for the owner's providers. It queues local
work without inference. Remaining work includes supported adapters, account-specific
authorization and billing evidence, budget enforcement, autonomous engine dispatch,
custom connections and live continuation. See the [live blocker](../blockers/M1-07-subscription-route.md).

## Earlier checkpoint 2026-12-12

In progress at 2a687b9 and 6faf75a. The shared runner, process control, section worker,
deadlines and provider selection are in workers/shared. The OpenCode smoke path uses
the adapter with the existing live gate and audit. The status query checks matching
onboarding metadata and sealed bytes without exposing credentials.

Deterministic tests cover single-provider roles, disabled IDs, priority order, context
refusal, unknown costs, metered refusal, unknown coursework terms, inherited billing
variables, invalid sections, late writing and review replies, and fixture rejection.
See [adapter guide](../PROVIDER_ADAPTERS.md). No live request was made.

Next implement provider-specific evidence at the document broker boundary and supported
adapters. Remaining work includes provider configuration and order persistence, budget
enforcement, engine dispatch, safe custom connections, compatibility checks, and
cross-provider continuation with renewed grants and consistent citations. No multi-provider
execution has been demonstrated. See the [live blocker](../blockers/M1-07-subscription-route.md).


**State:** In progress. **Requested by:** the owner, 2026-12-10. **Depends on:** nothing. All steps can be built and tested now.

## Goal

A student can use **any AI model they have access to**, alone or in any combination. Claude, Gemini, ChatGPT and OpenCode are the
main ones and get ready-made support. They are not the limit: other hosted services and models running on the student's own computer
must also work. Switching takes a few clicks and no code or file editing.

**Gemini is the suggested default**, and the student can choose any other. ChatGPT web chat is no longer a preferred route. The approved rules are
in [DECISIONS section 7](../../DECISIONS.md#7-ai-provider-choice-2026-12-10).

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
5. **Support any other model** through an "Other AI" option in settings. Cover two general connection types: a service with an
   OpenAI-compatible address, including local model servers, and a command-line AI tool. Test the connection before use, and apply
   the same cost, data and safety checks as for the main providers.
6. **Save the student's choices:** which providers are on, their order, and an optional provider for each role (writing and
   checking). One provider must be enough for everything.
7. **Run jobs from the engine.** Pick up queued work, use the first eligible provider, and save progress. If a provider fails
   or reaches a limit, try the next enabled one. If none is left, wait and say why.

## Hard parts to solve and test

These are the likely failure points. Do not skip one, hide it or leave it for later without saying so. Solve each one and prove it with a
test, or escalate it as described below.

| Hard part | Required result |
|---|---|
| Models format answers differently | Invalid output is rejected and retried with a clear correction; it never reaches the document |
| Small models have short context limits | Work is split or the model is refused with a reason; instructions and rubric are never silently cut |
| A model is too weak for the task | Failed checks lead to the next enabled provider or an honest incomplete draft, never a false "ready" |
| A provider stops halfway: limit, sign-out, crash or timeout | Finished sections are kept, and another provider continues from there |
| Two providers contribute to one document | The result has consistent headings, citations and style, with no repeated sections |
| A cancelled or replaced job replies late | The late reply is ignored and no process is left running |
| A tool updates and changes its commands or output | The app detects the mismatch and reports it instead of guessing |
| Cost or data terms are unknown | The provider is blocked for real coursework, with the reason shown |
| A custom address or command is unsafe | Only the student can set it in settings. Assignment text and AI output can never change it, and a command never runs through a shell |
| Assignment text contains hidden instructions | They are treated as content and cannot change providers, tools or permissions |

## When to escalate

First investigate: reproduce the problem, check current official documentation and try a focused fix. Then escalate if a provider's terms or
interface prevent the required result, two requirements conflict, a fix would weaken a safety rule, or progress has stopped. Follow
[escalation](../IMPLEMENTER_HANDOFF.md#when-something-blocks-you). One blocked provider does not stop work on the others.

## Rules

- Treat AI output as untrusted. Workers get no file, shell, web or plugin access unless a task explicitly needs it.
- For tools with their own sign-in, use that sign-in. Never read or copy its tokens. If a service needs an API key, the student enters it
  in the app, and it is stored encrypted with the existing Windows key protection, never in a file or log.
- Prevent accidental billing. For example, an API key in the environment can make a subscription tool charge per use, so
  remove such variables from the worker's environment.
- Never switch to a provider the student has not turned on, or to a paid route. Pay-per-use is off until the student enables
  it for a named provider and sets a spending limit. Stop before that limit is exceeded.
- Keep provider and model names out of shared code. Discover models or let the student choose.

## Done when

- `tests/unit/providers.test.ts` passes, including `single-provider-covers-all-roles`, `disabled-provider-never-called`,
  `unknown-cost-blocked`, `paid-off-by-default`, `spending-limit-stops-work`, `fallback-follows-user-order` and `billing-variables-removed`.
- `tests/integration/provider-contract.test.ts` runs the same set of checks against every adapter, including both "Other AI" types.
- Every row under "Hard parts" has a named passing test, or a recorded escalation. The task note lists which. A row with an open
  escalation means the task is not complete.
- `tests/integration/provider-switch.test.ts` passes, including `switch-keeps-completed-sections`,
  `no-provider-waits-with-reason`, `engine-runs-queued-work` and `stored-credential-shows-connected`.
- The existing unit and integration suites still pass.
- A short guide explains how to add a provider.

Use simulated provider programs in these tests. A real run belongs to [M1-07](M1-07.md) and needs the user to sign in.
