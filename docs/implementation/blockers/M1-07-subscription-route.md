# M1-07 live subscription route

## Verification update 2026-12-12

The Codex status-only preflight at b174cd0 returned PLAN_NOT_VERIFIED. The available
sign-in does not establish included-only use. The fixed public test now has a separate
Codex route, with no prompt sent during preflight. Google documents Antigravity
[headless mode](https://antigravity.google/docs/cli/headless/) and a
[credit preference](https://antigravity.google/docs/cli/credits/). Effective per-call
billing and tool restrictions remain unverified. No settings were changed.

## Earlier notes


Open on 2026-12-12. The approved plan is 99b47e9. Work began from 5b08a81 on
feature/provider-workers. See P-01 and BUILD_STATUS for the implementation checkpoint.

The owner confirmed Claude, Gemini and ChatGPT sign-ins and excluded OpenCode.
On Windows with Node 24.19.0, `codex login status` returned exit 0 and reported ChatGPT
authentication. No account tokens were opened. No live assignment was dispatched,
no provider was charged by this test and there is no live artifact to reconcile.
The development harness and the student app have separate credentials and permissions.

The owner limited the test to existing Claude, Gemini and ChatGPT accounts. The Claude
Code status command also reported subscription sign-in. The Gemini check verifies the
Antigravity CLI installation only. No account settings were changed. The owner's comment
about checking status concerns the probe itself and does not authorize extra usage.

## What prevents the run

The existing live tool verifies an OpenCode route only. A CLI on PATH and a successful
sign-in do not establish no-charge execution, tool isolation or a grant bound to a
specific account and model. Do not supply simulated evidence to the live tool.

Official sources checked 2026-12-12

- [Codex scripted execution](https://developers.openai.com/codex/noninteractive/)
  supports noninteractive work. [ChatGPT credits](https://help.openai.com/en/articles/12642688-using-credits-for-flexible-usage-in-chatgpt-personal-plans)
  can be used after the included allowance. Login status does not rule this out.
- [Claude Code conditions](https://code.claude.com/docs/en/legal-and-compliance)
  distinguish users running the published binary from products reusing subscription
  credentials. Do not extract OAuth credentials. Verify the supported interface,
  billing controls and applicable account terms before enabling an adapter.
- [Google consumer sign-in changes](https://developers.google.com/gemini-code-assist/docs/deprecations/code-assist-individuals)
  rule out assuming the legacy Gemini CLI consumer login still works. The coding
  helper's Antigravity access does not authorize the coursework engine.

## Resolution

Prefer a provider-supported included-only route. Verify that credits and overages
cannot be consumed, run a synthetic packet through the live grant and cost gates,
then check the editable file, rubric, render, restart and sanitized audit. Until
then keep these routes unavailable. Retention and training terms for the specific
account must also be verified before any real coursework. No permission for paid
access or school writes is requested.

## Reviewer prompt

Review P-01 and M1-07 in Academic Agent at the checkpoint in BUILD_STATUS.
Which documented interface can enforce included-only calls, isolate model tools
and bind the authorization to the selected account without reading credentials?
Use the three sources above as starting points. Identify an executable verification
step, remaining evidence gaps and any needed owner action. Keep school access off.
