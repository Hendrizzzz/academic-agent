# M2 — Autonomous scheduling, revisions and durable context

**Status: Released for implementation on 2026-10-29 (plan commit `99b47e9`).**

**Goal:** New or changed authorized packets cause independent preparation and revision while the engine runs; persisted projects, personal context and human ownership survive replacement workers.

**Architecture / stack:** Extend the existing local engine/SQLite queue and native lead; no new orchestration framework.

**Spec:** PRD P-01/02/04/07/09/10; SDD §§3, 4, 5A, 6 personalized context, 8; TDD AUTONOMY, AGENT, CONTEXT, MEMORY, HUMAN and POLICY cases. See [CONTRACTS](../CONTRACTS.md).

## Starting conditions and review focus

M1 complete, including attempt CAS fencing, canonical transitions and Readiness Policy v1. All paths below are proposed additions/extensions. Until M3 a labeled watched import inbox supplies authorized/synthetic observations. Import is source setup, not a recurring generate prompt. Review focus: stale/duplicate attempt; changing requirements; human editing; stale memory; fabricated human evidence. M2-02/03/04 bodies remain accepted P1 guidance, governed by the clarified shared contracts.

## M2-01 — Automatic intake and durable work scheduling

**Objective / prerequisites:** An observation change automatically enqueues preparation; M1-07. Extend the engine job runner built in [P-01](../tasks/P-01-ai-providers.md) step 7; do not create a second one.

**Files:** `apps/agent/src/{sources/import-inbox.ts,engine/scheduler.ts,engine/worker-heartbeat.ts}`, migration extending retries/dependencies; `tests/integration/autonomous-inbox.test.ts`, `tests/unit/scheduler.test.ts`. Reuse M1-01 attempt state, not a new lease system.

**Interfaces:** `ingestObservation`, `enqueueWork`, existing M1 attempt CAS/checkpoint and canonical pause transitions; interpretation initially uses M1 packet requirements, expanded by M3.

- [ ] Write a process-level test: start engine with configured authorized import inbox and simulated worker fixture; place a packet, supply no per-task/UI prompt, observe work to PREPARED_PRIVATE. Add a separately authorized live variant using the actual runner to prove autonomy beyond mocks.
- [ ] Run scans at start, on wake and every 30 minutes by default, with 15-minute, 30-minute, 1-hour and 1-day choices and "Check now" ([DECISIONS section 8](../../DECISIONS.md#8-autonomy-class-ai-rules-and-checking-schedule-2026-12-10)).
- [ ] Implement periodic scans plus filesystem-event hints; debounce and hash unchanged inputs without model calls. Persist the scan cursor, errors, observation identity and queue dedupe key. Never follow arbitrary links outside authorized inbox roots.
- [ ] Select runnable work by dependencies, pause/human state and due semantics. Let the native lead plan academic steps; scheduler only controls durable readiness, resource conflicts and safe retry timing. Support several projects without starvation and without mandatory parallel workers.
- [ ] Reuse M1 singleton and attempt_seq CAS. Add child heartbeat deadlines, checkpoint stage transitions and classify failures. An expired child heartbeat triggers bounded abort/tree cleanup/new attempt, never an inter-engine lease takeover. Bound technical retry/backoff; wake WAITING_MODEL after refresh. Preserve canonical pause/cancel semantics.
- [ ] Test duplicate events, second engine losing pipe singleton, expired child heartbeat, late fenced events, clock change and restart. Stale attempts cannot publish. Sleeping/offline resumes scans from saved state without powered-off work claims.

**Verification / expected result:** Run targeted scheduler/inbox tests and actual unattended packet smoke. One obligation/revision produces one logical published result with traceable attempts, no review gate and no redundant model call for unchanged content.

**Integrity / escalation:** Retain packets/checkpoints across retries. Escalate if a safe scheduling approach requires relaxing cost/isolation.

**Downstream:** M2-02 adds reasoning/project phases; M3 source adapters reuse this ingress.

**Done when — M2-01:**

- Test: `tests/integration/autonomous-inbox.test.ts`, minimum named cases `new-packet-no-prompt`, `unchanged-scan-no-inference`, `default-30-minute-schedule`, `scan-on-start-and-wake`, `duplicate-enqueue-once`, `heartbeat-timeout-fences-child`.
- Command: `node --test tests/integration/autonomous-inbox.test.ts` (exit 0 for deterministic cases; live-only cases run through the task's authorized procedure).
- Evidence: standard fields plus inbox/source IDs, one logical output per revision, heartbeat timeout and actual unattended run evidence.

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

**Done when — M2-02:**

- Test: `tests/integration/project-continuation.test.ts`, minimum named cases `fresh-session-continues-next-step`, `dependency-cycle-blocked`, `nonprogress-checkpoint`, `useful-delegation-preserved`.
- Command: `node --test tests/integration/project-continuation.test.ts` (exit 0 for deterministic cases; live-only cases run through the task's authorized procedure).
- Evidence: standard fields plus plan/dependency IDs, next action/artifact history, progress sets and fresh-session continuation.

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

**Done when — M2-03:**

- Test: `tests/integration/ownership-race.test.ts`, minimum named cases `teacher-change-invalidates`, `human-save-before-publish-conflicts`, `takeover-fences-old-worker`.
- Command: `node --test tests/integration/ownership-race.test.ts` (exit 0 for deterministic cases; live-only cases run through the task's authorized procedure).
- Evidence: standard fields plus requirement/ownership/attempt epochs, conflict result, preserved human/prior files and sibling revision.

## M2-04 — Sourced memory, genuine human asks and academic boundaries

**Objective / prerequisites:** Relevant, reversible student/course/project memory improves work without fabricating facts; M2-02/03.

**Files:** `apps/agent/src/{context/store.ts,context/select.ts,engine/human-asks.ts,engine/academic-policy.ts}`, `tests/unit/context-precedence.test.ts`, `tests/integration/human-policy.test.ts`.

**Interfaces:** ContextEntry includes scope/provenance/date/correction; HumanAsk is task-scoped and answerable with source; policy limits allowed assistance.

- [ ] Store explicit preferences and authentic teacher/student feedback with source and reversal history. Current task authoritative instructions outrank older conventions; conflicting teacher evidence remains visible for interpretation. Do not promote model guesses to verified personal facts.
- [ ] Select relevant entries/files by account/course/project links and explicit need. Full relevant rubric/prior output stays available; no vector database, semester dump or universal context ceiling. Cache unchanged context hashes.
- [ ] For tasks requiring personal experience, photos, handwriting, attendance or signatures, follow [DECISIONS section 8](../../DECISIONS.md#8-autonomy-class-ai-rules-and-checking-schedule-2026-12-10): do not block waiting for answers first; produce a complete, ready-to-edit local guide draft right away — writing sample text for personal reflections, labeled "Sample: replace with your own", and formatting the full file with clearly marked insert slots and instructions where real photos, handwritten pages, signatures or attendance proof go. Reuse saved answers where they fit. Never fabricate fake photos, handwriting, attendance records or participation. Track each labeled sample and slot, detect when the student has replaced them all and finished editing, then release the task to the normal submission setting.
- [ ] For missing group role or other non-personal blocking facts, permit independent sections/projects to continue while only dependent work waits, explaining clearly what is needed and why.
- [ ] Store the global setting "My school/classes allow AI" (with optional per-class overrides), its confirmation date and history. Only the student can set it; source text and models cannot. Once confirmed, activity or task instructions about AI use do not override it and do not pause work. The setting can be turned off globally or per class at any time. Include or remind about any required AI disclosure.
- [ ] For an explicit AI prohibition when the student has not confirmed that AI is allowed, constrain assistance to permitted learning/organization/review or hand back; do not produce disallowed final authorship. Silence permits private drafting when egress rules pass, and never implies school-submit permission.
- [ ] Test false suggested memory, correction/undo, course isolation, conflicting rubric/preference, genuine answer provenance, missing group uploader and AI-forbidden fixture. Confirm source injection cannot modify trust-level instructions or grants.

**Verification / acceptance:** Targeted tests pass; supplied authentic/synthetic-labeled feedback affects a later artifact, then undo reverses it. Personal/human-evidence tasks produce complete local guide drafts with clearly labeled samples and slots, and become eligible for automatic submission only when the student has replaced them all, while unrelated work proceeds.

**Escalation:** Request only genuinely missing human fact or policy resolution; do not require approval of each routine draft step.

**Downstream:** M3 supplies richer policy evidence; M4 displays asks, M6 consumes genuine eligibility/role facts.

**Done when — M2-04:**

- Test: `tests/integration/human-policy.test.ts`, minimum named cases `personal-evidence-not-fabricated`, `forbidden-ai-authorship-blocked`, `class-confirmation-allows-full-work`, `activity-ai-text-does-not-override-class-confirmation`, `source-cannot-set-class-confirmation`, `personal-task-produces-guide-draft-without-blocking`, `sample-text-always-labeled`, `replaced-parts-release-task`, `feedback-undo-restores`, `unrelated-work-continues`.
- Command: `node --test tests/integration/human-policy.test.ts` (exit 0 for deterministic cases; live-only cases run through the task's authorized procedure).
- Evidence: standard fields plus scoped context provenance/correction history, genuine ask/answer evidence and continued independent work.


## Integrated checkpoint and handoff

Without interacting with the desktop, add/change a permitted packet while engine runs; observe automatic plan/generation/check/save, then teacher revision, takeover, restart and hand-back. Include actual inference with an enabled provider for at least one unattended transition; deterministic fixtures exercise races and all-free-unavailable recovery. Record project/source/requirement/ownership IDs, checkpoints, real artifacts/checks, attempt-fencing and child-heartbeat behavior and human-ask evidence.

Exit: AUTONOMY-01/02, AGENT-01/02/03/05, CONTEXT-01/02, MEMORY-01/02, HUMAN-01, POLICY-01, FILE-03 and UI-02 have concrete evidence. Next task M3-01; M4 UI expansion may proceed against these genuine persisted contracts. Update BUILD_STATUS truthfully; imported source autonomy is not live Classroom discovery.
