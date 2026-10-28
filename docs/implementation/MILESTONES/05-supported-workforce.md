# M5 — Supported browser workforce and optional Codex

**Status: DRAFT — AWAITING INDEPENDENT REVIEW; P2.**

**Goal:** Prefer supported browser-chat workers when useful, transfer complete relevant documents, recover real artifacts and preserve independent OpenCode-only work.

**Architecture / stack:** Small adapters around existing lead, broker, events and store; no consumer scraping gateway or permanent fleet.

**Spec:** PRD P-03/08/09/09A/10; SDD §§2, 5 optional Codex, 5A, 6 browser/document authority; TDD WEB-01–04, AGENT-01–05, COST-02, OC-03.

## Starting conditions and review focus

M0-03 performs early mechanism investigation without M2/M4/UI. M5-01 implements its capability record after M1 contracts; actual M5-02/03 dispatch needs M2; settings integration waits for M4-02 only. No probe replaces M1 free-only proof. Paths are proposed. Review focus: developer-only tools, wrong account, incomplete transfer/return, session loss and paid/disabled fallback. Sol/Luna are roles, not callable identities.

## M5-01 — Probe supported installed-app capability

**Objective / prerequisites:** Turn M0-03 evidence into truthful app capability and verify a supported mechanism; M1 contracts and authorized environment. No M2/M4 dependency for probe itself.

**Files:** `apps/agent/src/workers/browser/{capabilities.ts,adapter.ts}`, capability settings UI, `tests/unit/browser-capability.test.ts`; concise capability evidence.

**Interfaces:** WorkerCapability records mechanism, account/session, attachment/result types, permission/entitlement, freshness and blocked reason.

- [ ] Consume M0-03's candidates: documented first-party Work/Codex/browser interface, documented app-usable connector/companion protocol, separately labeled user-mediated fallback. Check installed-app invocation, permitted unattended use, full document/result interfaces and entitlement. One focused session (maximum two hours) ends with evidence or blocker. Coding-chat-only tools and user-mediated handoff do not prove unattended WEB-01.
- [ ] Probe permitted chat invocation, document attachment, completion monitoring and editable-result recovery through a supported interface. Verify account, required prompts and entitlement. No inference before cost/authorization gates pass.
- [ ] Implement available/unsupported/needs-auth/temporarily-unavailable with reasons/version/expiry. Unsupported consumer automation never justifies prohibited DOM/network scraping or bypassed platform prompts.
- [ ] Test absent browser, expired login, wrong account, no file return, provider denial and accidentally advertised developer-only tool. Failed capability leaves free OpenCode fallback selectable.

**Verification / acceptance:** Record actual supported probe or actual absence/denial. Browser installation alone is insufficient; an unavailable probe cannot claim WEB-01.

**Escalation / downstream:** If none qualifies, record WAITING_BROWSER and request F-13 owner decision: retain blocked target while independent OpenCode continues, or explicitly approve OpenCode-first release scope change. Pending answer grants no waiver/automation authority. Do not generalize local failed probe into universal impossibility. M5-02 requires a proven eligible route.

**Done when — M5-01 (P2):**

- Named proposed test: `tests/unit/browser-capability.test.ts`; cases: `developer-only-tool-rejected`, `missing-result-interface-unsupported`, `unavailable-route-preserves-fallback`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npx --no-install vitest run tests/unit/browser-capability.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, M0 candidate matrix, supported installed-app docs/probe, blocked reason and explicit pending/received owner decision. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.

## M5-02 — Complete handoff and durable result

**Objective / prerequisites:** Real authorized browser worker roundtrip; M5-01 available, M1/M2 broker.

**Files:** `apps/agent/src/workers/browser/{dispatch.ts,results.ts}`, broker destination checks, `tests/integration/browser-roundtrip.test.ts`, private smoke procedure.

**Interfaces:** Existing `buildPacket`/`runWorker`; chat handles are replaceable metadata; trusted result transport returns verified candidate manifest.

- [ ] Build packet with complete relevant rubric/PDF/references, current revisions, prior artifact and checkpoint. Standing grant avoids routine per-file prompts; provider/school restrictions, credential exclusions and mandatory platform consent remain binding.
- [ ] Verify current account/chat before transfer. Use supported attachments/file access and record delivered hashes or explicit incomplete status. Several chats/operators may be useful if truly available; no fixed model/version count.
- [ ] Persist packet, dispatch/progress, returned files and next action locally. Retrieve only through permitted download/file/connector path. Validate path/type/hash/provenance and existing rubric/render checks. Chat text claiming a file exists is not artifact return.
- [ ] Test wrong destination, expiry after transfer, attachment failure, unrelated secret file, changed rubric, closed tab and missing remote result. Preserve useful work/checkpoint and permit fresh worker continuation without old chat history.
- [ ] Run one authorized synthetic assignment roundtrip and a recovery failure. Separate actual supported invocation from mocks. School cookies/tabs/submission tools never enter this adapter.

**Verification / acceptance:** Real WEB-01/03/04 evidence where supported plus negative tests; substantive editable output passes common publication checks. Unsupported route stays blocked while WEB-02 fallback is demonstrated, never fabricated.

**Escalation / downstream:** Unsupported transfer/result requires fallback or review of a material replacement mechanism. M5-03 uses actual capabilities/health.

**Done when — M5-02 (P2):**

- Named proposed test: `tests/integration/browser-roundtrip.test.ts`; cases: `full-packet-transferred`, `wrong-account-denied`, `closed-tab-fresh-worker-resumes`, `returned-artifact-verified`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npx --no-install vitest run tests/integration/browser-roundtrip.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, Actually supported invocation/attachment/result evidence with hashes or explicit WEB-01 live blocker; no simulated success. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.

## M5-03 — Adaptive preference and fallback

**Objective / prerequisites:** Lead chooses useful eligible workers while preserving Free-only guarantees; M5-01, M5-02 where available.

**Files:** `apps/agent/src/workers/{dispatch.ts,health.ts}`, lead context/mode enforcement, `tests/integration/workforce-fallback.test.ts`.

**Interfaces:** `checkRoute` gates mode/capability/privacy/entitlement; common events/results. Backend enforces limits; native lead chooses strategy.

- [ ] Supply truthful current capabilities. Balanced prefers supported browser workers when useful; lead may select free OpenCode or combinations by task/quality/health. No static model-to-task table or one-worker ceiling.
- [ ] Enforce OpenCode-free-only before any dispatch; browser/Codex cannot run there. Reapply full-route free gate for every native delegation; browser path requires supported entitlement and no paid API fallback. Record actual selected worker/reason/result, usage only if exposed.
- [ ] On unavailable browser, quota/attachment/result error, checkpoint and choose eligible free OpenCode or WAITING_MODEL. Avoid repeating completed work or publishing late results after takeover; use attempt fencing. Do not lower quality to hide failure.
- [ ] Test Balanced available/unavailable browser, partial output, all routes unavailable, mid-dispatch mode change and late result. Demonstrate the same substantial task entirely in OpenCode-free-only without browser/Codex.

**Verification / acceptance:** Preference/fallback tests and production-path smoke pass. Mark actual versus mocked browser legs. Browser failure cannot block independent free-only work when an eligible route exists.

**Escalation / downstream:** Stop unsafe adapter boundaries; trusted submission in M6 stays separate.

**Done when — M5-03 (P2):**

- Named proposed test: `tests/integration/workforce-fallback.test.ts`; cases: `balanced-prefers-eligible-web`, `browser-unavailable-free-fallback`, `free-only-no-web-codex`, `late-result-fenced`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npx --no-install vitest run tests/integration/workforce-fallback.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, Lead route reasons/capability digests, actual independent free-only output and honest real/mock browser leg. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.

## M5-04 — Optional enabled Codex and workforce checkpoint

**Objective / prerequisites:** Legitimate Codex capability only when explicitly enabled; M5-03, runtime authorization for any live use.

**Files:** `apps/agent/src/workers/codex/{capabilities.ts,runner.ts}`, settings, `tests/unit/codex-policy.test.ts`, M5 evidence.

**Interfaces:** Common runner/events/broker, separate entitlement evidence; no assumed OpenAI API credits.

- [ ] Inspect supported installed CLI/interface, authentication and actual entitlement/limits without paid API routing. Absent route stays unavailable; do not auto-install a billable integration.
- [ ] Persist explicit enable/disable and data scope; default disabled. Lead may choose enabled valuable Codex without first exhausting free attempts, while Free-only always excludes it. Revocation blocks new dispatch and safely fences pending work.
- [ ] Reuse runner tool/workspace/event validation with no school credentials. Test disabled, unavailable quota, unknown usage and enabled allowed dispatch. Live smoke requires actual user runtime enablement; fixture tests never imply entitlement.
- [ ] Record supported-browser proof or concrete gap, packet egress, free-only independence, optional Codex state and recovery. Update BUILD_STATUS from actual results.

**Verification / acceptance:** AGENT-04/COST-02 pass; optional adapter has tested legitimate route or honest unavailable state. Browser proof remains separate and pending if blocked.

**Escalation / downstream:** No assumed Plus-funded API calls/new spending. M6 consumes verified output/capability matrix, never general-worker school authority.

**Done when — M5-04 (P2):**

- Named proposed test: `tests/unit/codex-policy.test.ts`; cases: `disabled-codex-denied`, `enabled-entitled-route-selectable`, `quota-unknown-not-invented`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npx --no-install vitest run tests/unit/codex-policy.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, Explicit enablement/entitlement or unavailable state; scoped packet/tool policy and actual usage when exposed. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.


## Completion and handoff

Run workforce/packet/cost tests, actual free-only workflow and authorized supported browser smoke where possible. Record real/mocked legs and installed-app mechanism. A known unsupported preferred route needs an explicit blocker and fallback; an uninvestigated route is not complete. Do not self-waive browser-workforce requirements.
