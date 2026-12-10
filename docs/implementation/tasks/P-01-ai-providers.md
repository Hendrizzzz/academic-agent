# P-01: Swappable AI providers

**State:** Done (engine side; the screens are U-01). **Requested by:** the owner, 2026-12-10. **Depends on:** nothing. All steps can be built and tested now.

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

## Result (2026-12-11)

Built on branch `feat/p01-ai-providers`. Paths are relative to `apps/agent/src`.

- **Shared code moved** out of `workers/opencode`: `workers/runner.ts`, `workers/section-worker.ts`, `workers/process-tree.ts`.
- **One interface** (`providers/adapters.ts`, `ProviderAdapter`): refresh status, current status, send a prompt with a cancel signal.
  Status covers installed or not, signed in or not, limit reached, tool version, cost kind, data terms and context size.
- **Route check generalized** (`providers/route.ts`). OpenCode keeps its own stricter gate (`workers/opencode/eligibility.ts`); every other
  provider goes through the neutral gate. Both are checked again before every document read and every prompt.
- **Adapters:** OpenCode (`providers/opencode.ts`, wraps the existing private server, free-route gate and `promptOnRoute`), Gemini CLI,
  Claude Code and Codex (`COMMAND_PRESETS`), "Other AI" command-line tool, and "Other AI" OpenAI-compatible address (hosted or local).
- **Settings** (`providers/settings.ts`, table `settings`): enabled providers in order, optional writer and checker, pay-per-use opt-in with
  a spending limit per provider, and custom "Other AI" entries. Nothing is enabled by default. API keys are sealed with Windows DPAPI.
- **Jobs run from the engine** (`engine/service.ts`, `engine/jobs.ts`): the engine picks up queued work every 2 seconds, plans it,
  writes it section by section, checks it and publishes it, switching providers when one stops. Pausing or cancelling stops the AI.
- **New engine messages:** `providers.list`, `providers.test`, `settings.save`, `providers.saveKey`, `assignment.import`,
  `assignment.imports`, `engine.activity`. `today.list` now carries the assignment title, course and due date. Slow work runs in the
  background and the app polls, because the channel closes a connection after 5 silent seconds.
- **Bug fixed:** `modelAccess` now reads `providerId`.
- **Staging** (`tools/runtime/stage-engine.mjs`) now ships the whole engine source, the contract schemas and only the production
  libraries the engine imports (docx, pdfjs-dist, @napi-rs/canvas and their dependencies).

### Sources checked 2026-12-11

| Provider | Non-interactive use | Sign-in and billing | Data terms |
|---|---|---|---|
| Claude Code | `claude -p --output-format json`, prompt on standard input ([CLI reference](https://code.claude.com/docs/en/cli-reference)) | Own sign-in. `ANTHROPIC_API_KEY` switches to pay-per-use, so it is removed | [Consumer terms](https://www.anthropic.com/news/updates-to-our-consumer-terms): training only if the user opts in |
| Codex | `codex exec --sandbox read-only -` ([non-interactive](https://developers.openai.com/codex/noninteractive)) | Own ChatGPT sign-in. `CODEX_API_KEY`/`OPENAI_API_KEY` switch billing, so they are removed | [Data controls](https://help.openai.com/en/articles/7730893-data-controls-in-chatgpt): may train unless turned off |
| Gemini CLI | `gemini -p ... --output-format json`, answer in `response` ([headless](https://geminicli.com/docs/cli/headless/)) | Own Google sign-in. `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `GOOGLE_CLOUD_PROJECT` switch billing and are removed | [Terms and privacy](https://geminicli.com/docs/resources/tos-privacy/): personal accounts may be used for training |
| Local model servers (for example Ollama) | OpenAI-compatible `/v1/models` and `/v1/chat/completions` ([Ollama](https://docs.ollama.com/api/openai-compatibility)) | None | Runs on this computer |

**Honest limits.** Gemini CLI is not installed on the development computer, and since 2026-06-18 Google moves free and Google One
accounts to Antigravity CLI, so Gemini CLI sign-in may need a paid plan; the app says so. OpenCode needs the app's own pinned
OpenCode 2.1.4 runtime, which is packaged in M4; until then a developer points `ACADEMIC_AGENT_OPENCODE_EXE` at it, and otherwise
OpenCode shows as unavailable with the reason. No live AI run was made (that is M1-07).

### Hard parts and their tests

| Hard part | Test |
|---|---|
| Models format answers differently | `invalid-answer-is-retried-with-correction`, `output-parsing-is-strict-and-accumulates-references` |
| Small models have short context limits | `context-too-small-refused-not-cut` (refused with a reason; nothing is cut) |
| A model is too weak | `weak-provider-hands-over-or-waits-never-ready` |
| A provider stops halfway | `switch-keeps-completed-sections`, `spending-limit-hands-over-mid-document` |
| Two providers contribute to one document | `switch-keeps-completed-sections` (each section once, in order, headings unique) |
| A cancelled job replies late | `cancelled-job-late-reply-ignored`, `cancel-stops-the-tool`. This test found a real bug (a late reply was saved) and it is fixed in `workers/runner.ts` |
| A tool updates and changes its output | `gemini/claude/codex-preset-follows-the-contract` (version change means test again; unknown output is `TOOL_OUTPUT_UNRECOGNIZED`) |
| Cost or data terms unknown | `unknown-cost-blocked`, `coursework-needs-known-data-terms`, `paid-off-by-default` |
| Unsafe custom address or command | `settings-reject-unsafe-other-ai`, `other-ai-command-follows-the-contract` (no shell; launchers outside their folder refused) |
| Hidden instructions in assignment text or AI output | `hidden-instructions-change-nothing`, `prompt-carries-section-task-documents-as-data-and-no-secrets-or-paths` |

No escalation was needed.

**Known test timing note.** `crash-before-db-commit-reconciles` uses a fixture route that is fresh for one minute and renders with
LibreOffice twice. When the whole integration suite runs on a busy computer it once took 61 seconds and the route lapsed; alone it
takes 15 seconds, and the next full run passed. Watch it; the fix would be a longer fixture route in that test only.

## How to add a provider

1. **A command-line AI tool with its own sign-in:** add an entry to `COMMAND_PRESETS` in `providers/adapters.ts`: the program name,
   arguments for a single non-interactive answer with the prompt on standard input, cost kind, data terms with the source link and
   date, context size, an output parser that throws `ProviderError` codes, and a sign-in hint. Add any billing variables it reads to
   `BILLING_OR_DEVELOPER` in `providers/command.ts`.
2. **A service with an OpenAI-compatible address:** nothing to code. The student adds it under "Other AI" in Settings.
3. **Anything else:** implement `ProviderAdapter` (refresh, current, send) and add it in `providers/registry.ts`.
4. Add the new preset to the loop in `tests/integration/provider-contract.test.ts` and teach `tests/fixtures/providers/fake-cli.mjs`
   its output shape. The contract test then checks sign-in, limits, unknown output, cancel, version change and that no billing
   variable reaches it.
