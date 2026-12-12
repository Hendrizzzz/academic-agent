# Subscription CLI adapters

Checked 2026-12-12 against official sources and Codex CLI 0.177.3 on Windows. This note covers P-01 step 4 for routes that use a
sign-in the student already has. A finding here is not an authorization. No inference was run while building this.

## Findings

| Service | Verdict | Why |
|---|---|---|
| ChatGPT through Codex | Candidate, limited | `codex exec` is documented for scripted use with saved ChatGPT sign-in. `codex app-server` has a read-only status that reports credits, spend controls, plan and account. Credits are spent automatically with no off switch, and app-server sign-in "has never been permitted for commercial or hosted services". |
| Claude Code | Not permitted | Anthropic does not permit third-party developers "to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users". The login probe does not establish included-only use. |
| Gemini CLI | Unsupported | Login with Google stopped serving individual, AI Pro and AI Ultra tiers on 2026-06-18. Third-party use of the services behind it violates the terms. Google documents [headless calls](https://antigravity.google/docs/cli/headless/) and a [credit preference](https://antigravity.google/docs/cli/credits/). No per-call guarantee of the effective billing and tool settings was established. |

Sources, with each verdict summarized in [findings.ts](../../apps/agent/src/workers/subscriptions/findings.ts):

- [Codex non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode),
  [ChatGPT credits](https://help.openai.com/en/articles/12642688-using-credits-for-flexible-usage-in-chatgpt-personal-plans),
  [Codex app-server sign-in](https://developers.openai.com/siwc/token-sharing-open-source/codex-app-server),
  [ChatGPT plan in partner tools](https://help.openai.com/en/articles/20001542)
- [Claude Code legal](https://code.claude.com/docs/en/legal-and-compliance),
  [CLI reference](https://code.claude.com/docs/en/cli-reference),
  [usage credits](https://support.claude.com/en/articles/12429409-extra-usage-for-paid-claude-plans)
- [Gemini Code Assist deprecation](https://developers.google.com/gemini-code-assist/docs/deprecations/code-assist-individuals),
  [Gemini CLI terms](https://geminicli.com/docs/resources/tos-privacy),
  [Antigravity migration](https://antigravity.google/docs/cli/gcli-migration/)

## What counts as included-only for Codex

[codex-evidence.ts](../../apps/agent/src/workers/subscriptions/codex-evidence.ts) returns `INCLUDED_ONLY` only when all of these hold.
Anything missing, unexpected or malformed blocks, with a named reason.

- `codex --version` is a version whose status schema and exec flags were checked (0.177.3 only).
- `account/read` reports ChatGPT sign-in on a personal plan: free, go, plus, pro, prolite or promax. Workspace plans are blocked
  because workspace credits and USD usage-based billing are not fully described to members.
- `account/rateLimits/read` names an account, reports `ordinaryUsageAllowed: true`, and every usage bucket matches the plan, has
  no limit reached, has no spend control, and reports credits with `hasCredits: false`, `unlimited: false` and a zero or null balance.
- `model/list` includes the selected model.
- The student has recorded two facts no interface reports: automatic credit purchase is off, and use is personal and
  non-commercial. Each needs a past timestamp.

The account ID is stored only as a SHA-256 digest. Email, user ID and balances never leave the evaluator.

## Adapter behavior

[codex-adapter.ts](../../apps/agent/src/workers/subscriptions/codex-adapter.ts) implements the shared `Provider` contract.

- `inspect()` reports `INCLUDED` only while the last evidence is included-only and fresh (5 minutes by default). Otherwise it
  reports `UNKNOWN`. `termsKnown` is always false because retention and training terms for coursework were not verified, so
  `chooseProvider` admits only `SYNTHETIC_PUBLIC` material.
- `refresh()` reads status and binds the adapter to the first included-only account, plan, version, executable hash and model.
- `prompt()` runs one call at a time. It rereads status before the call and refuses on any block or binding change, then rereads it
  after. If any post-check fails, it discards the output and revokes the adapter, including when a limit is reached.
- `routeFacts()` gives the provider, model, account digest, executable hash, configuration digest, catalog digest, evidence digest
  and times for an `EligibleRoute`.
- `audit()` lists phase, time and outcome only. It never records prompt text.

[codex-status.ts](../../apps/agent/src/workers/subscriptions/codex-status.ts) starts `codex app-server --listen stdio://`, sends
`initialize`, `account/read` (no token refresh), `account/rateLimits/read` and `model/list`, then stops the server. It never starts a
thread or turn. [codex-exec.ts](../../apps/agent/src/workers/subscriptions/codex-exec.ts) runs `codex exec --json --ephemeral
--ignore-user-config --ignore-rules --sandbox read-only` in an empty temporary folder with the prompt on stdin, model tools turned
off with `--disable`, web search off and approvals set to never. Both use an empty environment plus profile paths, so API keys and
billing variables are never inherited, and neither uses a shell.

## Integration

Run `npm run smoke:codex` for the status-only preflight. A blocked result exits with code 1.
The last read on 2026-12-12 returned `PLAN_NOT_VERIFIED`. No prompt or account identifier was logged.

The [synthetic report entry](../../tools/smoke/codex-artifact.ts) requires explicit owner authorization,
a personal-use confirmation and confirmation that automatic credit purchase is disabled. It can only
select the fixed public report. The [binding](../../tools/smoke/subscription-report.ts) uses a scoped
document grant and the in-memory subscription route. Each access checks the route and public grant.
No subscription binding is installed for desktop coursework.

## Limits and open items

- **No live call has been made.** The exec flags `--disable <feature>`, `-c web_search="disabled"` and `-c approval_policy="never"`
  are taken from 0.177.3 help, feature list and configuration docs, not from a run. If Codex rejects a flag, the call exits with an
  error and fails closed. Any tool event in the output rejects the reply.
- **Race window.** Credits bought between the before and after checks could be spent. The after check discards that output and
  revokes the adapter, but cannot undo the charge. Automatic purchase cannot be read, so the student's confirmation that it is off
  is required.
- **Terms.** App-server sign-in is not permitted for commercial or hosted services. This route suits only a student's own
  non-commercial use. A distributed product needs Sign in with ChatGPT partnership or an API key with a spending limit.
- **Workspace plans.** A Team, Business, Enterprise or Edu plan stays blocked until the workspace's credit and usage-based billing
  behavior for members is verified.
- **Data terms.** Retention and training terms for Codex with a ChatGPT plan were not found, so real coursework stays blocked.
- **Context.** Codex does not report model context, so the engine supplies a conservative byte budget.

## Remaining live proof

First establish that the account can enforce included-only use. Workspace plans remain blocked.
No prompt should be sent without that evidence. A personal-use confirmation cannot override a blocked plan.
