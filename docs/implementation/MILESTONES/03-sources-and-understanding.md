# M3 — Authorized source discovery and grounded requirements

**Status: DRAFT — AWAITING INDEPENDENT REVIEW; P2.**

**Goal:** Discover formal and embedded obligations, interpret revisions, and show truthful account/surface coverage.

**Architecture / stack:** Read-only source adapters → observation store → native interpretation → existing queue. API, supported authorized browser read and import have distinct coverage.

**Spec:** PRD P-01/02/07/10; SDD §§2–4, 6; TDD SOURCE-01–07, SECURITY-01, HUMAN-01/POLICY-01; Issue #1 source awareness and quality requirements.

## Starting conditions and review focus

M2 complete. Source discovery never receives submission capabilities. Live access requires the correct authorized account and school/provider permission; absent access permits visibly imported/sanitized coverage. All paths below are proposed. Review focus: false all-clear on partial pagination; wrong account; duplicate Classwork/Stream work; PDF-only requirements; source injection requesting privilege.

## M3-01 — Account-bound read capability and coverage

**Objective / prerequisites:** Establish a permitted read route and represent its limits; M2-01, CONTRACTS AccountSource.

**Files:** `apps/agent/src/sources/{adapter.ts,capabilities.ts,coverage.ts,classroom-reader.ts}`, OS credential references; `tests/unit/source-coverage.test.ts`, `tests/integration/source-auth.test.ts`.

**Interfaces:** Proposed `SourceReader.probe()` returns verified account, supported surfaces and permission status; `scan(cursor)` returns observations, next cursor, per-surface coverage and errors. No write method.

- [ ] Inventory supported API/connector/browser read mechanisms on the implementation machine. Probe identity and a small authorized course/surface read without remote mutation. Record tool/version, scope, actual account and operations; installation/login alone is insufficient.
- [ ] Consume M0-02 Cloud project/OAuth readiness. Use only required read scopes, separate credential handles and record consent audience/publishing status, actual expiry and school-admin restrictions. External Testing refresh tokens expire after seven days except basic-identity-only scopes; Classroom scopes are not that exception. invalid_grant/reauthorization enters WAITING_SOURCE(reason NEEDS_AUTH), retaining coverage/work with actionable reconnect. Never request write scopes to solve reads.
- [ ] API coverage explicitly records comments as BLOCKED(API_UNAVAILABLE); Classroom REST has no coursework/announcement comment resource. A permitted dedicated browser route may fill the gap; assignment/announcement responses never imply comments were checked.
- [ ] Browser reader uses a dedicated school-source profile, never a ChatGPT-worker profile, and trusted deny-by-default action allowlist: navigation/DOM reads and individually vetted nonmutating reveal/pagination. No raw model click/form RPC; refuse Turn in/comment/unsubmit before invocation. POST can carry read RPCs: HTTP-method filtering cannot prove read-only. General workers cannot access this authenticated profile.
- [ ] Persist complete/partial/blocked/unknown/stale coverage per account/course/surface with observation/last-success times and pagination. Empty means complete only when identity, scope and all pages were verified. UI summaries derive from these records.
- [ ] Test wrong account, revoked/Testing-expired token, 403/404, closed browser, timeout, stale cache and partial pagination. Test Turn in/comment/unsubmit/unknown-action refusal while permitted reads work. Preserve work/coverage; failure never means zero obligations.
- [ ] If no allowed live route exists, retain import adapter and mark connected capability blocked. Save sanitized reproduction and missing authorization. Request new permissions only through the blocker protocol when actually necessary.

**Verification / acceptance:** Targeted auth/coverage tests pass; actual read probe or documented denial is recorded. Assert mutation tools/endpoints are unreachable through this adapter. A denied read is not live discovery success.

**Escalation / downstream:** Unsupported surface → alternate read/import options, never policy bypass. M3-02 consumes coverage/observations; M4 displays capability status.

**Done when — M3-01 (P2):**

- Named proposed test: `tests/integration/source-auth.test.ts`; cases: `wrong-account-not-empty`, `testing-expiry-needs-auth`, `comments-api-blocked`, `browser-turnin-comment-unsubmit-denied`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npx --no-install vitest run tests/integration/source-auth.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, Actual authorized read/denial, account/surface coverage, OAuth status/expiry and allowed/denied browser action trace. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.

## M3-02 — Multi-surface observations and safe extraction

**Objective / prerequisites:** Preserve formal work, Stream/materials/comments and linked document evidence without duplicate tasks; M3-01.

**Files:** `apps/agent/src/sources/{sync.ts,identity.ts,attachments.ts,extract.ts}`, `tests/fixtures/sources/`, `tests/integration/source-sync.test.ts`.

**Interfaces:** Observations retain native/import identity, parent, account, hash, times, surface and text/page spans; attachment manifests feed existing broker.

- [ ] Implement paginated/incremental reads for supported surfaces only. API Classwork/announcements/materials never imply comments coverage. Link permitted browser-comment observations to dedicated read capability/account/provenance or record blocked comments. Use bounded backoff and no inference for unchanged polls; retain snapshots, blocked files and auth/freshness limits.
- [ ] Link duplicates through native IDs/URLs and relationship evidence. Match inferred candidates conservatively; uncertain matches remain linked candidates rather than merged unrelated assignments. Preserve conflicting source observations/statuses.
- [ ] Download relevant authorized attachments through trusted reader with bounded types/sizes, account-aware access and safe resolved paths. Guard redirects/private-network targets for remote fetches, ZIP traversal and active document execution. No source URL becomes unrestricted network/file access.
- [ ] Extract PDF/document content with page/section references using supported free tools. Detect image-only/corrupt/failed extraction; use permitted OCR if available or record missing coverage. Preserve eligible originals for a capable worker; never silently truncate rubric content.
- [ ] Test same assignment across Classwork/Stream, Stream-only essay, PDF milestone, inaccessible link, corrupt/oversized attachment and changing content at the same URL. Keep original coursework and credentials out of Git fixtures.

**Verification / acceptance:** Source-sync tests pass; representative sanitized data yields linked observations/page evidence, unchanged scans avoid inference, blocked files remain visible. Actual live surfaces are tested separately where authorized.

**Escalation / downstream:** Missing extraction affects dependent interpretation only; M3-03 consumes evidence/availability, M5 reuses manifests.

**Done when — M3-02 (P2):**

- Named proposed test: `tests/integration/source-sync.test.ts`; cases: `classwork-stream-linked-once`, `pdf-page-milestone-preserved`, `attachment-denial-visible`, `partial-page-not-all-clear`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npx --no-install vitest run tests/integration/source-sync.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, Observation/cursor hashes, source/page links, blocked comments/attachments and unchanged-poll zero inference. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.

## M3-03 — Versioned obligations and change propagation

**Objective / prerequisites:** Convert evidence into grounded formal/inferred work and scoped revisions; M3-02, M2-02/03.

**Files:** `apps/agent/src/requirements/{interpret.ts,reconcile.ts,dates.ts,policy.ts}`, `tests/unit/requirement-reconcile.test.ts`, `tests/integration/source-change-flow.test.ts`.

**Interfaces:** `interpret` returns immutable RequirementRevision with criterion/source links, due semantics, confidence, conflicts, policy/human constraints and dependencies; unknown facts stay unknown.

- [ ] Give eligible native lead relevant current observations, full rubric/PDFs, prior revision and project context. Validate structured output; inferred requirements/dates/policies cite actual spans/pages or remain uncertain.
- [ ] Distinguish official assignment, Stream obligation and guide milestone. Never invent Classroom cards, due dates, destination or submitted state. To-do/detail disagreement retains both observations and actionable uncertainty.
- [ ] Interpret authoritative teacher changes with provenance/rationale; never mechanically select strictest text or latest ingestion timestamp. Unresolved contradictions create scoped asks and preserve unaffected work.
- [ ] Publish new revision; mark affected outputs/checks stale, invalidate pending submission eligibility and enqueue revision through M2. Inaccessible/deleted/unknown observations never silently delete a project or mark it done. Policy/role interpretations retain evidenceKind MODEL_INFERENCE and can only block or ask, never satisfy an AUTO_SUBMIT enabling fact; use M6-01's authoritative-fact table.
- [ ] Test later teacher changes, date-only/timezone instant, missing deadline, contradictory guide/comment, inferred dependencies, AI restriction, personal photo and group-uploader rule. Reinterpret only affected evidence.

**Verification / acceptance:** Reconciliation and integrated change tests pass. Changed criteria produce new verified output linked to new evidence while retaining prior artifact. Human/permission gaps never become fabricated completion.

**Escalation / downstream:** Consequential unresolved source/policy conflict → scoped HumanAsk. M4 renders evidence/dates; M6 consumes current revision and genuine policy facts.

**Done when — M3-03 (P2):**

- Named proposed test: `tests/integration/source-change-flow.test.ts`; cases: `teacher-revision-stales-output`, `conflicting-dates-not-guessed`, `inferred-policy-not-enabling-submit`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npx --no-install vitest run tests/integration/source-change-flow.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, Prior/current requirement hashes, evidence/conflicts, scoped stale/revision and evidenceKind for interpreted policy. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.

## M3-04 — Autonomous multi-course source proof

**Objective / prerequisites:** Demonstrate source→preparation without per-task prompting; M3-01–03.

**Files:** `tests/integration/source-autonomy.test.ts`, authorized smoke runbook, sanitized M3 evidence and existing BUILD_STATUS.

**Interfaces:** Production source/engine/runner/artifact flow; no demo-only bypass.

- [ ] Run multi-course fixtures containing formal work, Stream-only essay, PDF milestone, duplicate work, conflicting status and blocked surface. Confirm actual stored/UI coverage and ordinary upcoming work.
- [ ] Where authorized, scan representative real surfaces and prepare a permitted assignment or clearly sanitized equivalent using actual eligible inference. Keep private links/evidence local. Do not modify schoolwork to manufacture changes; simulate those in labeled fixtures.
- [ ] Expire read access mid-scan, restart engine and change a fixture source during worker execution. Confirm partial coverage, prior output retention, revision invalidation and automatic safe continuation. Credentials never appear in packets.
- [ ] Save surface-by-surface results/gaps. If live auth is blocked, explicitly name imported behavior and missing connected proof; do not call import a connected Classroom milestone.

**Verification / acceptance:** SOURCE-01–07 have automated examples; available live surfaces have actual read evidence. Production-path autonomous work uses current free eligibility. External gaps remain in release matrix.

**Escalation / downstream:** Account/provider blocks follow BLOCKER_PROTOCOL while M4/M5 continue. Handoff includes coverage/cursors, observation/requirement hashes, links, dates/conflicts, actual reads/denials, restart and no-mutation evidence.

**Done when — M3-04 (P2):**

- Named proposed test: `tests/integration/source-autonomy.test.ts`; cases: `stream-only-work-prepared`, `partial-source-restart-preserved`, `credentials-excluded`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npx --no-install vitest run tests/integration/source-autonomy.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, Multi-course production-path source-to-output results, actual eligible inference, actual live surfaces or explicit gaps. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.


## Completion checkpoint

Implemented adapters and deterministic tests are distinguished from live account capabilities. Source-aware autonomous work is demonstrated on representative data; connected claims require actual permitted reads. Never copy the historical private archive to substitute for current observations. Next M4 extends real persisted views.
