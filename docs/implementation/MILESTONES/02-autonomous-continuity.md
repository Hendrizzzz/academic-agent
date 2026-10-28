# M2 — Autonomous scheduling, revisions and durable context

**Status: DRAFT — AWAITING INDEPENDENT REVIEW; P1.**

**Goal:** New or changed authorized packets cause independent preparation and revision while the engine runs; persisted projects, personal context and human ownership survive replacement workers.

**Architecture / stack:** Extend the existing local engine/SQLite queue and native lead; no new orchestration framework.

**Spec:** PRD P-01/02/04/07/09/10; SDD §§3, 4, 5A, 6 personalized context, 8; TDD AUTONOMY, AGENT, CONTEXT, MEMORY, HUMAN and POLICY cases. See [CONTRACTS](../CONTRACTS.md).

## Starting conditions and review focus

M1 complete. All paths below are proposed additions/extensions to M1's modules. Until M3, a clearly labeled watched import inbox supplies authorized/synthetic observations. Importing is a source setup mechanism, not a recurring prompt-to-generate button. Review focus: lease duplication; source change during verification; user editing during a run; stale memory overriding current rubric; human-only work falsely marked complete. Tasks below own these tests.

## M2-01 — Automatic intake and durable work scheduling

**Objective / prerequisites:** An observation change automatically enqueues preparation; M1-07.

**Files:** `apps/agent/src/{sources/import-inbox.ts,engine/scheduler.ts,engine/leases.ts}`, store migration extending retries/dependencies; `tests/integration/autonomous-inbox.test.ts`, `tests/unit/scheduler.test.ts`.

**Interfaces:** `ingestObservation`, `enqueueWork`, leases/fencing and checkpoint from CONTRACTS; interpretation initially uses M1 packet requirements, replaced/expanded by M3.

- [ ] Write a process-level test: start engine with configured authorized import inbox and free-only worker fixture; place a packet, supply no per-task/UI prompt, observe work to PREPARED_PRIVATE. Add a separately authorized live variant using the actual runner to prove autonomy beyond mocks.
- [ ] Implement periodic scans plus filesystem-event hints; debounce and hash unchanged inputs without model calls. Persist the scan cursor, errors, observation identity and queue dedupe key. Never follow arbitrary links outside authorized inbox roots.
- [ ] Select runnable work by dependencies, pause/human state and due semantics. Let the native lead plan academic steps; scheduler only controls durable readiness, resource conflicts and safe retry timing. Support several projects without starvation and without mandatory parallel workers.
- [ ] Acquire transactional lease/fencing token, heartbeat, checkpoint on stage transitions and classify retryable versus authorization/policy failures. Bound technical retries with backoff; wake WAITING_MODEL after refresh, not a tight loop. Prevent two engine instances claiming the same profile.
- [ ] Test duplicate filesystem events, concurrent engines, expired lease, late old worker events, clock change and restart. A stale attempt must not publish. Sleeping/offline machine resumes scans from durable state and never claims activity while powered off.

**Verification / expected result:** Run targeted scheduler/inbox tests and actual unattended packet smoke. One obligation/revision produces one logical published result with traceable attempts, no review gate and no redundant model call for unchanged content.

**Integrity / escalation:** Retain packets/checkpoints across retries. Escalate if a safe scheduling approach requires relaxing cost/isolation.

**Downstream:** M2-02 adds reasoning/project phases; M3 source adapters reuse this ingress.

## M2-02 — Native lead planning and project dependencies

**Objective / prerequisites:** Handle multi-step/multi-week work through durable lead decisions; M2-01.

**Files:** `apps/agent/src/engine/{work-plan.ts,context-packet.ts,progress.ts}`, `apps/agent/src/store/projects.ts`, `tests/integration/project-continuation.test.ts`.

**Interfaces:** Project milestones link requirement revisions, output dependencies and next safe action. Worker requests keep the same `runWorker` contract; additional native subagents use eligible routes.

- [ ] Define a small structured work-plan result: intended deliverables, prerequisites, required sources/human inputs, next phase and verification strategy. Validate it as untrusted model output; do not build a second planner DSL or fixed task-to-model router.
- [ ] Give native lead full relevant instructions/rubric, saved context and files. Allow native research/subagents/specialist critique when useful and cost-eligible. Persist actual selected strategy and results, not a fabricated model thought stream.
- [ ] Use a synthetic multi-week project with two dependent outputs. Persist completed evidence and future milestones with genuine source page references. Restart with no prior chat/session and require a fresh worker to continue the remaining step from files/state.
- [ ] Measure progress through changes to work/evidence and unresolved criteria. Stop redundant technical retries or non-improving loops with a resumable reason; do not hardcode exactly one agent or two content revisions. Usage values remain unknown when unavailable.
- [ ] Test missing prerequisite, circular dependency, stale upstream output and independent ready branches. Cycles yield an actionable blocked state; a changed upstream artifact invalidates dependent verification, not unrelated projects.

**Verification / acceptance:** Run project-continuation tests; demonstrate fresh-session continuation of a real or clearly labeled synthetic project. Plans drive actual artifacts, not cards alone.

**Security / escalation:** Lead cannot elevate provider/school capabilities through a plan field. Escalate actual interface limitations of native delegation rather than adding a general framework speculatively.

**Downstream:** M3-03 requirements feed dependency graph; M5 expands eligible workers without replacing lead.

## M2-03 — Requirement revision, takeover and artifact conflict safety

**Objective / prerequisites:** Preserve user work and revise only against current evidence; M2-01/02.

**Files:** `apps/agent/src/{engine/revision.ts,artifacts/ownership.ts,store/requirements.ts}`, desktop revision/takeover controls; `tests/integration/ownership-race.test.ts`.

**Interfaces:** Immutable RequirementRevision; `requestControl` and compare-and-swap `publishCandidate` use requirement revision, prior artifact and ownership epoch.

- [ ] Create a new requirement revision on meaningful source edits and mark affected artifacts STALE with a reason. Preserve prior sources/output and enqueue a scoped recheck/revision automatically. Do not destroy a useful completed draft.
- [ ] Takeover increments ownership epoch, cancels/fences pending publication and lets the user edit in their actual editor. Hash before every publish and submission, including edits made while engine was stopped. Store human changes as the new baseline on explicit hand-back.
- [ ] Revision requests record requested change, parent artifact and current requirements. Worker writes a sibling candidate; visible comparison/history lets the user recover old output. Pause persists through restart and stops new worker steps/publication according to documented safe cancellation semantics.
- [ ] Test teacher change during verification, user save just before publication, two revision requests, stale worker completion after takeover and file lock/access denial. Require a conflict result and retained candidate, never silent overwrite. Returning control does not revive an obsolete source revision or submission approval.

**Verification / acceptance:** Targeted race tests pass under controlled barriers; manually edit a generated document, restart and request revision, demonstrating preserved human content and prior version.

**Security / escalation:** Never infer approval from an editor closing or a model claiming “user approved.” Escalate unrecoverable data loss immediately with paths/hashes and safe checkpoint.

**Downstream:** M4 history/control UX; M6 exact-version authorization uses the same invariants.

## M2-04 — Sourced memory, genuine human asks and academic boundaries

**Objective / prerequisites:** Relevant, reversible student/course/project memory improves work without fabricating facts; M2-02/03.

**Files:** `apps/agent/src/{context/store.ts,context/select.ts,engine/human-asks.ts,engine/academic-policy.ts}`, `tests/unit/context-precedence.test.ts`, `tests/integration/human-policy.test.ts`.

**Interfaces:** ContextEntry includes scope/provenance/date/correction; HumanAsk is task-scoped and answerable with source; policy limits allowed assistance.

- [ ] Store explicit preferences and authentic teacher/student feedback with source and reversal history. Current task authoritative instructions outrank older conventions; conflicting teacher evidence remains visible for interpretation. Do not promote model guesses to verified personal facts.
- [ ] Select relevant entries/files by account/course/project links and explicit need. Full relevant rubric/prior output stays available; no vector database, semester dump or universal context ceiling. Cache unchanged context hashes.
- [ ] Implement asks for actual personal experience, photos, attendance, handwriting, group role or missing fact. Permit independent sections/projects to continue; only dependent work waits. Ask explains what is needed and why, with no fabricated placeholder treated as final evidence.
- [ ] For explicit AI prohibition, constrain assistance to permitted learning/organization/review or hand back; do not produce disallowed final authorship. Silence permits private drafting when egress rules pass, and never implies school-submit permission.
- [ ] Test false suggested memory, correction/undo, course isolation, conflicting rubric/preference, genuine answer provenance, missing group uploader and AI-forbidden fixture. Confirm source injection cannot modify trust-level instructions or grants.

**Verification / acceptance:** Targeted tests pass; supplied authentic/synthetic-labeled feedback affects a later artifact, then undo reverses it. Human-only requirement remains honestly incomplete without evidence, while unrelated work proceeds.

**Escalation:** Request only genuinely missing human fact or policy resolution; do not require approval of each routine draft step.

**Downstream:** M3 supplies richer policy evidence; M4 displays asks, M6 consumes genuine eligibility/role facts.

## Integrated checkpoint and handoff

Without interacting with the desktop, add/change a permitted packet while engine runs; observe automatic plan/generation/check/save, then teacher revision, takeover, restart and hand-back. Include actual eligible free-only inference for at least one unattended transition; deterministic fixtures exercise races and all-free-unavailable recovery. Record project/source/requirement/ownership IDs, checkpoints, real artifacts/checks, lease behavior and human-ask evidence.

Exit: AUTONOMY-01/02, AGENT-01/02/03/05, CONTEXT-01/02, MEMORY-01/02, HUMAN-01, POLICY-01, FILE-03 and UI-02 have concrete evidence. Next task M3-01; M4 UI expansion may proceed against these genuine persisted contracts. Update BUILD_STATUS truthfully; imported source autonomy is not live Classroom discovery.
