# M5 — AI providers: live proof and reliability

**Status: Released for implementation on 2026-10-29 (plan commit `99b47e9`).** Rewritten on 2026-12-10 to follow
[DECISIONS section 7](../../DECISIONS.md#7-ai-provider-choice-2026-12-10). Task IDs are unchanged.

**Goal:** Prove with real use that the student's chosen AI providers can receive complete task documents, return usable work, and
replace one another without losing progress.

**Relation to P-01:** [P-01](../tasks/P-01-ai-providers.md) builds the shared interface, the adapters and the settings, tested with simulated
providers. M5 proves them live and closes the gaps that simulation cannot show. Do not build a second adapter layer.

**Spec:** DECISIONS section 7; PRD P-03, P-08, P-09, P-09A and P-10; TDD WEB-01–04, AGENT-01–05, COST-01/02 and OC-03, read as applying to
any enabled provider.

## Starting conditions and review focus

P-01 is complete. M5-01 can begin as soon as a person has connected a provider; M5-02 to M5-04 also need M2. Nobody signs in, pays or accepts
terms on the user's behalf. Review focus: wrong account, unexpected cost, incomplete documents, lost progress and calls to a provider that is
turned off.

## M5-01 — Verify each provider's real capability

**Objective / prerequisites:** Replace assumptions with observed facts for every provider that is connected; P-01.

- [ ] For each connected provider, record the version, sign-in method, available models, context size, cost status, data terms and the official
  source and date that permit this use.
- [ ] Run one small authorized request on public sample text. Confirm the model, cost, output and cancellation behave as the adapter expects.
- [ ] Test a signed-out account, an exhausted limit, an unsupported version and a provider that returns no usable result.
- [ ] Show each result in settings as available, needs sign-in, limited or unavailable, with the reason. Installation alone is not proof.

**Escalation:** If a provider's terms or interface do not permit this use, mark it unavailable, record the evidence and continue with the others.
Never scrape a consumer chat website.

**Done when — M5-01:**

- Test: `tests/unit/provider-capability.test.ts`, minimum named cases `installed-is-not-connected`, `unsupported-version-reported`,
  `unavailable-provider-preserves-others`.
- Command: `node --test tests/unit/provider-capability.test.ts` (exit 0 for deterministic cases; live-only cases run through the task's authorized procedure).
- Evidence: standard fields plus a capability record for each provider, labeled live or not connected.

## M5-02 — Complete handoff and durable result

**Objective / prerequisites:** Prove a full assignment round trip with a real provider; M5-01 and M2.

- [ ] Send the complete relevant instructions, rubric, references, earlier version and checkpoint under the student's standing permission.
  Exclude credentials and unrelated coursework.
- [ ] Confirm the account before sending. Record what was delivered, or state what could not be.
- [ ] Save progress and returned work locally. Accept a result only after the normal format, source and rubric checks.
- [ ] Test a missing document, a changed rubric, a lost session and a result that claims a file exists when it does not.
- [ ] Complete one authorized sample assignment, then repeat it with an interruption and a new session.

**Done when — M5-02:**

- Test: `tests/integration/provider-roundtrip.test.ts`, minimum named cases `full-packet-transferred`, `wrong-account-denied`,
  `lost-session-fresh-worker-resumes`, `returned-artifact-verified`.
- Command: `node --test tests/integration/provider-roundtrip.test.ts` (exit 0 for deterministic cases; live-only cases run through the task's authorized procedure).
- Evidence: standard fields plus provider, model, delivered document hashes, output checks and a live or simulated label.

## M5-03 — Student order, roles and fallback

**Objective / prerequisites:** Prove that mixed and single-provider setups both finish work; M5-01 and M5-02.

- [ ] Follow the student's provider order and role choices. Within them, the lead may choose how to divide the work.
- [ ] When a provider fails or reaches a limit, keep finished work and continue with the next enabled provider. If none is left, wait and say why.
- [ ] Recheck cost, permission and data terms before every call, including calls made by a provider's own helper agents.
- [ ] Test one provider doing everything, a mix, a change of settings during work, a late reply and all providers unavailable.

**Done when — M5-03:**

- Test: `tests/integration/provider-fallback.test.ts`, minimum named cases `student-order-respected`, `single-provider-completes-work`,
  `failure-continues-with-next-provider`, `late-result-fenced`.
- Command: `node --test tests/integration/provider-fallback.test.ts` (exit 0 for deterministic cases; live-only cases run through the task's authorized procedure).
- Evidence: standard fields plus the reason for each provider choice, and one real single-provider result.

## M5-04 — Opt-in, spending limits and final check

**Objective / prerequisites:** Prove that the app never uses or pays for anything the student did not choose; M5-03.

- [ ] Confirm that a provider that is turned off is never called, including when others fail. Turning one off stops its new work safely.
- [ ] Confirm that pay-per-use is off by default, needs the student's opt-in for that provider and stops before the limit is exceeded.
- [ ] Show usage only when the provider reports it. Otherwise say it is unknown.
- [ ] Record the final state of every main provider and both "Other AI" connection types. Update BUILD_STATUS from observed results.

**Done when — M5-04:**

- Test: `tests/unit/provider-policy.test.ts`, minimum named cases `disabled-provider-denied`, `paid-use-requires-opt-in`,
  `spending-limit-enforced`, `unknown-usage-not-invented`.
- Command: `node --test tests/unit/provider-policy.test.ts` (exit 0 for deterministic cases; live-only cases run through the task's authorized procedure).
- Evidence: standard fields plus the student's settings, the observed cost and any provider left unverified.

## Completion and handoff

M5 is complete when at least one provider has finished real work alone, fallback has been proven, and every other supported provider is either
proven or listed with the reason it is not. Do not describe a simulated result as a working provider.
