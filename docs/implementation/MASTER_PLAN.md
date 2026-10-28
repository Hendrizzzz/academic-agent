# Academic Agent Implementation Plan

**Status: P3 FINAL — reviewer-finalized; recommended for owner release; NOT yet released to implementation.**

**Plan revision and lineage (2026-10-28, Asia/Manila):**

1. **P1** (`66d321c`), planner draft. It received an independent review from Claude Code Opus 5.5: **REVISION REQUIRED**, report preserved in [reviews/66d321c-opus.md](reviews/66d321c-opus.md).
2. **P2** (`1abc99e`), planner revision with [dispositions](reviews/66d321c-dispositions.md).
3. **P3**, finalized by the same reviewer, who corrected the remaining defects directly; see the [final reconciliation](reviews/1abc99e-final-reconciliation.md). **P3.1** adds only the development orchestration and session protocol and a Resume Prompt to IMPLEMENTER_HANDOFF.

**What is and is not independent:** the P1 review was independent. The P3 edits are reviewer-authored and were only self-checked; no one independently reviewed them.

**Release:** implementation starts only after the owner explicitly releases the exact commit at the head of the plan branch (P3 or later). Record that release in IMPLEMENTER_HANDOFF.

**Goal:** Deliver the approved proactive Windows academic agent through recoverable, independently verifiable vertical slices.

**Architecture:** Thin Electron/React desktop; separately managed Node/TypeScript engine; SQLite and user-owned files; native OpenCode lead/agents with hard cost and capability gates; supported browser workers preferred when useful; isolated trusted submission executor.

**Tech stack:** Preferred stack above; concrete package versions selected and locked during implementation. No application packages exist yet.

**Spec:** [DECISIONS](../DECISIONS.md), [PRD](../PRD.md), [SDD](../SDD.md), [TDD](../TDD.md), [Issue #1](https://github.com/Hendrizzzz/academic-agent/issues/1).

For future agentic implementers: initialize the repository development skill; use upstream `executing-plans` when available and applicable. This package contains plans only and dispatches no implementation workers. Implementation is gated on the owner's explicit release of the P3 commit.

## Global constraints

- Preparation is autonomous after source/worker setup; optional review never blocks ordinary local preparation.
- Balanced mode prefers supported, permitted ChatGPT web workers when useful. OpenCode-free-only must independently complete substantial work; Codex is separately opt-in.
- ₱0 additional spend. Verify every effective primary/subagent/helper/compaction/maintenance/fallback route before calling; unknown cost blocks execution.
- Standing authorization covers complete relevant coursework documents to permitted workers. Mandatory platform consent, school/provider rules and credential exclusions still apply.
- Source discovery is read-only. LOCAL_ONLY is default, auto-submit OFF. Only trusted submission code can perform scoped configured writes in REVIEW_THEN_SUBMIT or AUTO_SUBMIT.
- Save real editable artifacts, check academic substance and visual/format quality, preserve human edits and recover after restart. Never fabricate human participation or receipts.
- No new general agent framework, gateway, cloud infrastructure, vector store or academic skills registry as a prerequisite.

## Baseline and authority

[BASELINE.md](BASELINE.md) records the inspected commit, issue, actual commands and failures. At base `e38c603`, the application directories contain README files only. There is no package manifest, runtime, database, UI or application test suite. Developer bootstrap files and four fixture tests exist. Three passed here; one Windows symlink fixture failed. No live model, browser, Classroom or submission path was exercised.

Authority order: current owner instructions and DECISIONS locked outcomes, PRD product promises, SDD observable contracts, TDD acceptance meaning, then this implementation proposal. Historical research is selective background only. If these conflict, record the exact conflict and follow [BLOCKER_PROTOCOL.md](BLOCKER_PROTOCOL.md); do not silently weaken a promise. The older handoff's call to start coding does not override the owner-release gate on this plan.

## Runtime and component boundaries

The engine owns SQLite/queue under a bundled pinned Node 24 runtime with node:sqlite; students need no system Node. Desktop uses a named-pipe singleton and a private per-launch token handshake, with profile ACLs verified, before data access. Node does not supply a custom pipe DACL. Engine secrets use the fixed DPAPI CurrentUser helper specified in CONTRACTS. No generic shell/database channel reaches renderer.

Inside the engine, ordinary modules handle source intake, versioned requirements, scheduling, worker eligibility, document brokerage, subprocess/result handling, artifact verification and persistence. Native OpenCode reasoning decides work strategy and useful delegation; deterministic code gates authority and durable transitions. No distributed job system is needed. Source and submission adapters use separate capability handles and credential scopes. The submission executor may be a tightly isolated module/process; credentials and mutation functions must never be supplied to the source reader or general workers.

Electron main/tray starts/attaches one detached engine per profile and supervises with backoff while present. Window closure leaves work running. If main is absent engine may continue but is unsupervised until relaunch; no perpetual service is promised. Explicit quit stops/checkpoints the owned tree; pause uses canonical abort/fencing semantics. M1 OS-restart proof uses manual relaunch; login startup is opt-in in M4. No work occurs while the machine is off.

[CONTRACTS.md](CONTRACTS.md) defines shared interfaces, record identity, state transitions, file ownership and evidence. These proposed contracts prevent each milestone inventing a different runner/store. Files named in milestone plans are proposed unless explicitly identified as existing. Equivalent internal organization is allowed; update affected references together.

## Lifecycle

1. Poll/import authorized sources; record identity, freshness, partial coverage and hashes. Reuse unchanged observations without inference.
2. Interpret changed evidence into source-linked requirement revisions and project dependencies. Distinguish formal assignments from Stream/PDF inferences; unknown deadlines remain unknown.
3. Automatically enqueue eligible work. The lead receives the complete relevant packet, durable checkpoint and sourced student/course/project context; chooses permitted workers and verification depth.
4. Gate all model routes and document egress, then execute in an isolated workspace. Save outputs and progress outside chat state.
5. Validate structure, rubric substance, references/calculations and visual quality; revise when useful. Atomically publish an immutable artifact version only against current requirements and unchanged ownership state.
6. Show PREPARED_PRIVATE with evidence and optional review. Continue independent work. Source changes, user edits or genuine blockers trigger scoped rechecks/asks rather than deletion or a universal approval queue.
7. Apply independent submission mode. Trusted code alone rechecks exact file, requirements, account, destination, timing and policy; records remote evidence or uncertainty. Preparation remains independent of this step.

## Dependency graph and milestones

| Milestone | Entry dependency | Integrated deliverable and exit gate |
|---|---|---|
| [M0 prerequisites](MILESTONES/00-prerequisites-and-capability-spikes.md) | Read-only investigation may begin now; account setup/mutations need actual owner authority | Four independent bounded tracks: private provider onboarding prerequisites, Cloud/OAuth setup, early supported-browser probe and same-project test-course readiness; no product code or live inference implied |
| [M1](MILESTONES/01-free-artifact-and-recovery.md) | Plan approved; authorized developer environment | Sanitized packet → real free-only OpenCode run → substantive DOCX → rubric/render checks → durable restart → actual desktop preview; no school-write capability |
| [M2](MILESTONES/02-autonomous-continuity.md) | M1 complete | Unattended new/changed packet intake, adaptive native lead, durable scheduling, multi-week dependencies, sourced memory, safe takeover/revision |
| [M3](MILESTONES/03-sources-and-understanding.md) | M2; authorized source access or explicit import fallback | Source-aware multi-course discovery including Stream/PDF, source changes and coverage; actual connected read proof if available |
| [M4](MILESTONES/04-desktop-and-formats.md) | M2; integrate M3 coverage as available | Premium accessible Today/Folio/Needs you/Upcoming, additional formats, Windows lifecycle/packaging and install recovery |
| [M5](MILESTONES/05-supported-workforce.md) | M5-01 probe starts via M0-03 without UI; runtime dispatch after M2; M4 UI only for settings integration | Supported browser-chat packet/result proof or verified unavailable status and complete OpenCode fallback; early owner decision if no permitted mechanism; optional enabled Codex |
| [M6](MILESTONES/06-submission-and-release.md) | M6-01/02/03 backend after M2 (settings/approval UI after M4-02); M6-04 after M1–M5 gates or explicitly recorded external capability gaps | Three submission policies; trusted mock/test destination, receipt/reconciliation; complete first-release Windows evidence |

Within a milestone prerequisites are explicit. M0-01/02/03/04 are independent tracks, not a mandatory prebuild stage or authorization to delegate agents. M0-03 establishes candidate-mechanism evidence before M5-01 implements its capability record. M4 can proceed after M2 without live school access. M6-01 backend policy/mock begins after M2; its optional settings UI waits for M4-02 and is not a backend prerequisite. Release integrates all milestone gates. A blocked account never counts as live success.

M1 is the earliest meaningful checkpoint, including a minimal real desktop view because PRD §3 and TDD §3 require it. It is deliberately larger than scaffolding: tasks M1-01 through M1-07 are not individually the milestone proof. M2 expands the continuous proactive workflow; M3 connects it to real academic sources. Neither an import-only demo nor a pretty dashboard is the full release.

## Verification and evidence

Write targeted deterministic tests for model eligibility, source identity/coverage, revision invalidation, atomic publication, M1 attempt CAS fencing, ownership, authenticated IPC and submission policy. M2 adds child heartbeat timeouts, not inter-engine leases. Add crash/ambiguity process tests and actual UI state checks. Live inference/account checks are separately labeled and never silently run in CI. Implementers commit a short task-local execution note before coding without reopening settled architecture.

**Test runner (decided P3):**
- **Engine/contracts tests** use Node 24's built-in `node --test` directly on `.ts` files. This is [verified] on v24.19.0 with `node:sqlite`, WAL and CAS. It adds no dependency and matches the existing repository test style. Code is limited to erasable TypeScript syntax; `tsc --noEmit` typechecks.
- **Desktop E2E** uses Playwright's Electron support behind `npm run test:e2e` ([proposed]; validated in M1-06).
- Changing the runner is an ordinary decision, provided every Done-when command is updated in the same commit.

**Done-when conventions (apply to every task block):**
- **Test lines** name the file and the *minimum* named cases. Every other test listed in the task body must also exist and pass.
- **Command lines** are [proposed] until M1-01/M1-06 create the scripts. Validate a command before reusing it. Never install packages implicitly or run inference through a deterministic test command.
- **Live-only cases** run only through the task's authorized procedure. Without authorization they are recorded LIVE_BLOCKED, never passed by a mock.
- **Standard evidence fields:** implementation commit, released plan commit, task ID, exact invocation and exit code, live/mock/deterministic label. Each block lists only the extra fields.
- **Completion:** a task is done only when its tests pass, its evidence is committed (sanitized), and no mandatory safety or readiness item is unresolved. A milestone is done only when its integration checkpoint passes, including required live proof.

Every task uses a small failing behavioral test where appropriate, the smallest implementation, a passing check, integration evidence and a focused commit. Test/packaging scripts introduced by M1-01 are proposed commands until created and run. See [BASELINE.md](BASELINE.md) for commands that actually exist now. A failure is evidence, not permission to bypass a gate.

For each milestone save a concise evidence manifest with commit, environment versions, input hashes, source kind, actual commands and exit codes, artifact hashes/paths, verification findings, restart scenarios and unsupported features. Runtime private artifacts/logs stay outside Git; commit only sanitized fixture/evidence summaries. Use the complete acceptance mapping in [TRACEABILITY.md](TRACEABILITY.md), including negative cases. No pass solely from a model's narrative.

## Risks and bounded investigation

| Risk / prerequisite | Owning task | Resolution and fallback |
|---|---|---|
| Shared OpenCode service ignores client isolation; system/Console policies and hidden routes | M1-02/03 | Private standalone/app-owned server only; all runtime XDG/DB paths; config/effective-policy digest; wrapper rejects bare client; recheck upgrades; no inferred pinning pass |
| Tiered costs, mixed paid/free provider, exposed account, paid implicit default | M1-02 | Every price tier/charge dimension zero; explicit root/child/maintenance pins; catalog closure (model-level `disabled`, default inside FREE set) checked without inference; first live run only under closure or NO_CHARGE_CAPABILITY account; detective audit cannot authorize a call |
| Unlisted config routes (`warming`, `share`, `update`, `references`, `instructions`, `enterprise`, future keys) | M1-02 | Explicit value for every key in the CONTRACTS v2.1.4 config-surface table; unclassified key → UNVERIFIED_CONFIG |
| No provider connected in isolated profile; unknown data handling | M0-01, M1-02 | Explicit isolated onboarding/DPAPI; no global auth copy. Owner decision: unknown retention/training blocks real coursework; synthetic public test grant remains separate |
| Free models disappear or require unavailable entitlement | M1-02, M1-07 | Refresh, preserve checkpoint, choose another eligible model or wait; never pay |
| Native file permissions not enforceable; unsafe generated-code execution | M1-03, M4-03 | M1 no shell/web/MCP/plugins/skills, verified path-scoped tools/deny asks; block if unenforceable. M4 uses verified opt-in Windows Sandbox; unsupported machines get static-only labeled gap |
| School OAuth/admin/Testing expiry; comments unavailable through API | M0-02, M3-01/02 | Early Cloud consent readiness; source NEEDS_AUTH reason/coverage, API comments blocked or trusted dedicated browser action allowlist; no HTTP-method-only read gate |
| Browser-chat unattended invocation/result return unsupported | M0-03, M5-01–03 | Early predeclared candidate probe/timebox; if none passes retain blocker and request owner scope decision; continue independent OpenCode, no scraping or silent waiver |
| Classroom attach/turnIn project restriction and receipt exactness | M0-04, M6-01/02 | Same-project instructor-owned test coursework/test student under separate authorization; TURNED_IN/history/driveFile identity plus nonconverted binary MD5; real unrelated coursework API unsupported/manual |
| Render/tool native dependencies missing on Windows | M1-04, M4-03 | Choose free supported generator/renderer, package or document prerequisites; no quality pass until actual render/content inspection |
| Human edits/source updates race with worker/submission | M2-03, M6-02 | Compare-and-swap revision/hash/ownership, immutable candidate, recheck before action, retain conflicts |
| SQLite/filesystem crash consistency and orphan processes | M1-01, M1-07, M4-04 | Durable journal, attempt fencing from M1, owned Windows tree kill, restart reconciliation; bundled runtime tests |
| Existing symlink fixture uses dir rather than production junction on Windows | Separate developer-tooling follow-up | Do not require Developer Mode to unblock product. Record baseline failure and fix in a separate tooling commit, not as M1 product work |

External subscriptions/authentication are not implied by CLI installation. No new spending, new permission grant, production student mutation or unsupported browser mechanism is authorized by this planning package. Investigation stays focused on an owning task, rather than reopening product research.

## First coherent release acceptance

- Actual unattended, source-grounded preparation through a verified current free-only route, producing meaningful editable output with rubric and render evidence; no per-task prompt needed.
- Persisted project, source revision, artifact history and next safe action survive worker/engine death, model loss, UI closure and restart. User edits, pause and resumption are honored.
- Real multi-surface source coverage when authorized; incomplete/blocked/imported states remain visible. Formal and inferred work stay distinguishable.
- Calm accessible Today/Folio/Needs you/Upcoming reads real state; source evidence, previews, revisions and takeover work. Representative document, presentation, spreadsheet and code tasks use appropriate checks.
- Balanced routing attempts supported eligible browser workforce when useful, transfers complete relevant materials under standing authority and verifies return, or reports a demonstrated capability gap with end-to-end OpenCode fallback. Optional Codex obeys enablement.
- Three independent submission modes work against a safe configured test/mock path. Default/unconfigured writes are impossible for general workers. Current-version preflight, genuine remote receipt semantics and uncertain-outcome reconciliation are tested. Live school support is claimed only for tested authorized destinations.
- Windows install/start/close/reopen/update-or-reinstall recovery procedures are demonstrated, private evidence retained locally and sanitized build status updated truthfully.

A local-core checkpoint may ship for testing with disclosed external gaps. Do not call it the fully connected first release or erase browser/source/submission goals. Unsupported destinations are an intentional per-destination state; an untested adapter is an implementation gap. No requirement is silently waived.

## Review and continuation

[REVIEW_PACKET.md](REVIEW_PACKET.md) contains the designated independent-review prompt and findings format. [IMPLEMENTER_HANDOFF.md](IMPLEMENTER_HANDOFF.md) is the future execution entry point. [BLOCKER_PROTOCOL.md](BLOCKER_PROTOCOL.md) defines scoped stops, minor decisions, material changes and resumable escalation.

P3 is the final planning revision; the [final reconciliation](reviews/1abc99e-final-reconciliation.md) records the finding status, the checks run and the residual risks. Implementation begins only after the owner explicitly releases the exact P3 commit.

The owner may also commission a fresh independent review of the P3 delta (`1abc99e..P3`) first. Neither step reopens product decisions. After release, plan defects found during implementation follow BLOCKER_PROTOCOL change control.
