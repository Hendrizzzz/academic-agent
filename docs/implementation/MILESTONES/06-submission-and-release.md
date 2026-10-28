# M6 — Trusted submission policies, receipts and release integration

**Status: DRAFT — AWAITING INDEPENDENT REVIEW; P2.**

**Goal:** Autonomous private preparation plus separately configured review/automatic submission through trusted code and truthful receipts; complete Windows release evidence.

**Architecture / stack:** Small policy/preflight/intent/reconciliation boundary with separate scoped credentials and narrow destination adapter; no general AI mutation tool.

**Spec:** PRD P-06/07/08; SDD §§3–4, 6 submission, 8; TDD SUBMIT-01–08, SECURITY-01/02, AUTONOMY-01/02; Issue #1 scoped submission/receipt/ownership requirements.

## Starting conditions and review focus

Policy/mock work may start after M2; release integrates M1–M5. A live mutation test requires a specifically authorized instructor-owned/synthetic destination and permitted method. Never use student coursework as a test target. Paths are proposed. Review focus: model text as authority/receipt; stale approval/hash; changed source/role; timeout after remote success; leaked worker mutation capability.

## M6-01 — Separate policy, exact approval and executor boundary

**Objective / prerequisites:** Three modes preserve preparation autonomy and deny unconfigured writes; M2 ownership/requirements. Backend policy/mock proceeds after M2; only settings/approval UI integration waits for M4-02, matching MASTER_PLAN.

**Files:** `apps/agent/src/submission/{policy.ts,preflight.ts,intent.ts}`, migration, scoped policy/approval UI; `tests/unit/submission-policy.test.ts`, `tests/integration/no-ambient-write.test.ts`.

**Interfaces:** SubmissionPolicy/Approval/Attempt, `preflightSubmission`; workers can suggest actions/artifacts but never enable policy or invoke privileged mutation.

- [ ] Default LOCAL_ONLY, auto-submit OFF. REVIEW_THEN_SUBMIT/AUTO_SUBMIT require explicit user-configured account/course/task/destination scope, types, timing, policy and revocation. Source/model cannot add destinations. Preparation remains independent.
- [ ] Review approval binds exact artifact hash/version, requirement revision, destination/account and policy revision. Any file/source/policy/ownership change invalidates it. UI shows current final preview and destination; filename approval is insufficient.
- [ ] Preflight checks current authoritative source freshness/revision, teacher policy, genuine group/uploader role, quality/hash, edit ownership, timing and exact target. Unknown mandatory facts block action rather than being guessed.
- [ ] Implement the authoritative-fact table below. Model inference can veto/ask, never satisfy a mandatory enabling AUTO_SUBMIT condition. Test inferred AI permission/uploader role without native evidence/explicit attestation → BLOCKED while private permitted work continues. Policy silence is not automatic submission permission.
- [ ] Protect mutation credentials/functions from reader, renderer, browser chats and OpenCode. Privileged transport accepts known validated intent/scoped user configuration only, never generic HTTP/browser commands. Test a synthetic sentinel destination.
- [ ] Test all modes, absent rule, wrong account/course, unsupported type, expired/revoked approval, changed hash/source/policy, takeover, missing group role and injection suggesting targets. LOCAL_ONLY still finishes private work unattended.

**Verification / acceptance:** Policy/no-ambient-write tests pass; trusted executor alone advances configured eligible intent. UI mode cannot force unsupported mutation.

**Escalation / downstream:** Expanded permissions require genuine owner authorization; retain prepared work. M6-02 consumes PreflightPass and immutable snapshot only.

### Authoritative preflight facts (F-11)

| Fact | Enabling source of truth | Insufficient evidence |
|---|---|---|
| Account/course/task/target | Fresh authenticated native IDs matching explicit user policy | Model URL/name or stale UI label |
| Write authority/mode | Explicit user configuration and current platform authorization, scope/revision/revocation | Model request or previous success |
| Teacher AI/authorship/submission policy | Native structured authoritative permission field explicitly expressing eligibility, or explicit student attestation naming actual current rule/source/date with no unresolved contradiction; raw source text is supporting evidence, not a model-enabled permission | Model interpretation of raw text, silence or generated statement |
| Group uploader/human prerequisites | Native authoritative role or explicit genuine student/group-authorized attestation and actual human evidence | Inferred role/fabricated participation |
| Requirement freshness/due window | Current trusted source revision/native due facts; scoped dated attestation only for unavailable facts, invalidated by relevant changes | Ingestion time alone or guessed deadline |
| File/readiness/ownership | Trusted Readiness Policy report, immutable SHA-256, ownership/edit epoch and exact current review approval if required | Worker “ready”, filename consent or stale check |
| Submission completion | Native exact-file/target receipt and adapter integrity checks | Local sent flag/model text or unauthenticated screenshot |

Persist evidenceKind, source/ref/hash, checked-at and expiry/revocation for each fact. MODEL_INFERENCE only restricts/asks and cannot become attestation automatically. Attestations are explicit/scoped and invalidate on relevant source/policy/role change. Missing enabling evidence blocks school writes in either mode; private drafting follows independent policy.

**Done when — M6-01 (P2):**

- Named proposed test: `tests/unit/submission-policy.test.ts`; cases: `local-only-autonomous-no-write`, `inferred-role-ai-permission-not-enabling`, `changed-hash-approval-invalid`, `revoked-scope-blocked`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npx --no-install vitest run tests/unit/submission-policy.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, Exact policy/approval/authoritative-fact provenance, current hashes/epochs and no-ambient-write integration result. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.

## M6-02 — Narrow destination and exact-file dispatch

**Objective / prerequisites:** One supported scoped attach/turn-in protocol with safe synthetic proof; M6-01.

**Files:** `apps/agent/src/submission/{adapter.ts,execute.ts,mock-destination.ts}`, optional permitted real adapter, `tests/integration/submission-roundtrip.test.ts`.

**Interfaces:** `executeSubmission(intentId)` → SubmissionOutcome. Adapter supports explicit attach/turn-in/status for a verified destination, never general school browsing.

- [ ] Build local synthetic destination with persistent remote-like state, stable file/version IDs and receipt query. Label MOCK/SYNTHETIC in UI/evidence; no real credentials. It proves protocol/negative behavior, not Classroom connectivity.
- [ ] Consume M0-04. Preferred live proof, only after actual authorization: instructor-owned controlled course, separate test student and coursework created through the same Developer Console project used for modifyAttachments/turnIn. Verify associatedWithDeveloper, roles/scopes; course/work creation and student mutation each need specific authority. Ordinary unrelated teacher-created coursework is API SUBMISSION_UNSUPPORTED unless genuine supported association proves otherwise. A browser executor needs a separate supported/permitted-ness decision and narrow trust boundary; otherwise MANUAL_HANDOFF. Never generalize all real courses as impossible or test on live student work.
- [ ] Persist intent before mutation, acquire ownership/revision fencing and repeat preflight immediately before action. Upload immutable trusted snapshot whose exact hash matches artifact/approval, never a mutable path. Hold if source freshness cannot be established.
- [ ] Persist distinct nonconverted binary Drive upload, attachment and turn-in phases. Store local SHA-256 and MD5 first. Native receipt matches account/course/coursework/studentSubmission, state TURNED_IN, materials driveFile.id, corresponding submissionHistory and Drive binary md5Checksum equal to local MD5, with server time/available version metadata. Re-read on completion/reconciliation. MD5 checks binary consistency, not adversarial authenticity; retain local SHA-256. Converted/native Google files lack this checksum and are ineligible for this exact-file v1 adapter. Missing/mismatched evidence remains uncertain/blocked. Upload alone is not turn-in.
- [ ] Test synthetic review-mode success, automatic success without routine per-task approval, scope revoked before dispatch, changed source/file during preflight and unconfigured destination. Real instructor-owned test action requires explicit authorization and actual remote evidence.

**Verification / acceptance:** Synthetic roundtrip has destination-owned exact-file receipt, explicitly synthetic. Real claims require actual permitted controlled destination. Unknown eligibility preserves private/manual work.

**Security / escalation:** Missing permission/linkage/policy or safe snapshot stops affected action; no browser bypass.

**Downstream:** M6-03 reconciles partial phases/uncertainty and validates receipts.

**Done when — M6-02 (P2):**

- Named proposed test: `tests/integration/submission-roundtrip.test.ts`; cases: `mock-receipt-labeled`, `same-project-test-receipt`, `wrong-md5-or-drive-id-not-verified`, `unrelated-project-unsupported`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npx --no-install vitest run tests/integration/submission-roundtrip.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, Distinct mutation phases, SHA-256/MD5, actual association/authorized test roles or live gap, TURNED_IN/history/driveFile/checksum receipt. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.

## M6-03 — Uncertain outcome and receipt integrity

**Objective / prerequisites:** Never duplicate possibly successful mutation or accept false evidence; M6-02.

**Files:** `apps/agent/src/submission/{reconcile.ts,receipt.ts}`, restart hook, `tests/integration/submission-crash.test.ts`.

**Interfaces:** `reconcileSubmission(attemptId)` returns verified/uncertain/unsupported/blocked/manual based on destination evidence; local intent ID is not remote idempotency unless supported.

- [ ] Save attempt/phase durably before mutation. Use remote idempotency only if actually supported; otherwise record target/file/version/time for read reconciliation. Do not promise network exactly-once semantics.
- [ ] Inject lost response after remote attachment/turn-in succeeds; kill engine before local receipt commit. Restart queries remote first and matches account/destination/assignment/file/version/status. VERIFIED requires native evidence, never a model or local “sent” log.
- [ ] Ambiguous/unavailable evidence preserves SUBMISSION_UNCERTAIN and blocks automatic duplicate retry. Offer manual verification. Retry only after authoritative non-occurrence evidence or supported idempotent reconciliation, never a generic timeout.
- [ ] Test duplicate callback, wrong file/version, stale receipt, account mismatch, partial attach, changed rubric and revoked reconciliation permission. Historical submission stays attached to its old version; changed local file never inherits submitted status.
- [ ] Show receipt/status/limitations in Folio without compulsory routine review. Human resolution cites actual evidence, never untrusted worker assertions.

**Verification / acceptance:** Crash/ambiguity tests prove no blind retry and exact-version receipts. Mock evidence cannot be confused with school evidence. Any real test action stays within authorized controlled destination.

**Escalation / downstream:** Unreconcilable remote status blocks submission only; M6-04 consumes complete evidence matrix.

**Done when — M6-03 (P2):**

- Named proposed test: `tests/integration/submission-crash.test.ts`; cases: `remote-success-response-lost-reconciles`, `uncertain-no-blind-retry`, `old-file-receipt-not-new-version`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npx --no-install vitest run tests/integration/submission-crash.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, Attempt/remote phase IDs, exact-file evidence, crash/restart/read-reconciliation sequence and mock/live distinction. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.

## M6-04 — Installed release integration and capability report

**Objective / prerequisites:** Validate coherent Windows app and report actual readiness; milestone gates completed or external blockers explicit.

**Files:** README/runbook, BUILD_STATUS, sanitized evidence/release matrix; `tests/e2e/release-flow.test.ts`.

**Interfaces:** Actual source/store/lead/worker/artifact/UI/submission paths, no demo-only runner.

- [ ] Run applicable typecheck/unit/integration/UI/build/package checks, including existing developer tests or separately documented unresolved baseline defect. CI uses sanitized fixtures; live reads/inference are opt-in. Never CI-submit actual coursework.
- [ ] Configure sources/workers once; discover/import new work unattended, create/check editable files, apply teacher change, preserve human edits and recover worker/engine/window/OS restart. Demonstrate no-free-model wait and restored-route continuation.
- [ ] Exercise real supported browser leg or documented unavailable route plus OpenCode fallback. Disabled Codex remains unused. Prove complete relevant document handoff and credential exclusions where supported.
- [ ] Exercise LOCAL_ONLY no writes; review mode holds only school mutation; automatic mode reaches scoped eligible synthetic/test destination; stale approval invalidates; uncertain success reconciles. Test installed environment beyond pure functions.
- [ ] Record PASS/LIVE_BLOCKED/IMPLEMENTATION_GAP/FAIL and evidence for every mapped acceptance row, with mock/live distinction. BUILD_STATUS reflects actual results, implementation commit, approval commit, package hash, prerequisites and recovery.
- [ ] Provide user setup/use runbook and remaining blockers. Local-core/testing release with disclosed external gaps is distinct from fully connected first-release completion; unimplemented mandated paths cannot be silently dropped.

**Verification / acceptance:** Deterministic safety/recovery checks pass, genuine M1 free-only output exists, unattended workflow and Windows UX work, submission protocol is proven and capability gaps are honest. Connected claims require their own actual proof.

**Escalation:** Safety/cost/integrity failure stops affected release feature. External gaps retain explicit fallback and owner decision if locked scope must change.

**Handoff:** Installed version, supported routes/types, evidence paths, policy defaults, backups, unresolved task IDs and last verified checkpoint; review significant deviations before declaring contract satisfied.

**Done when — M6-04 (P2):**

- Named proposed test: `tests/e2e/release-flow.test.ts`; cases: `unattended-source-to-artifact`, `all-three-modes-independent`, `installed-restart-preserves-work`, `capability-gaps-honest`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npm run test:e2e -- tests/e2e/release-flow.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, 57-row executed acceptance matrix, approval/implementation/package IDs, real output paths/checks and user recovery runbook. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.


## Completion evidence

Record mode/policy/approval/attempt IDs, exact artifact hash/revision, preflight results, mutation phase, native/mock receipt identifiers and reconciliation sequence. Redact credentials/unrelated private data. A planning file or model message is never proof of implementation or submission.
