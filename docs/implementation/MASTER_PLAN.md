# Academic Agent Implementation Plan

**Status: DRAFT — AWAITING INDEPENDENT REVIEW**

**Plan revision:** P1, 2026-10-28 (Asia/Manila). Approval must name the reviewed Git commit, not just P1.

**Goal:** Deliver the approved proactive Windows academic agent through recoverable, independently verifiable vertical slices.

**Architecture:** Thin Electron/React desktop; separately managed Node/TypeScript engine; SQLite and user-owned files; native OpenCode lead/agents with hard cost and capability gates; supported browser workers preferred when useful; isolated trusted submission executor.

**Tech stack:** Preferred stack above; concrete package versions selected and locked during implementation. No application packages exist yet.

**Spec:** [DECISIONS](../DECISIONS.md), [PRD](../PRD.md), [SDD](../SDD.md), [TDD](../TDD.md), [Issue #1](https://github.com/Hendrizzzz/academic-agent/issues/1).

For future agentic implementers: initialize the repository development skill; use upstream `executing-plans` when available and applicable. This assignment produces plans only. Implementation remains gated on actual independent review or explicit owner approval. No implementation workers are dispatched by this package.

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

Authority order: current owner instructions and DECISIONS locked outcomes, PRD product promises, SDD observable contracts, TDD acceptance meaning, then this implementation proposal. Historical research is selective background only. If these conflict, record the exact conflict and follow [BLOCKER_PROTOCOL.md](BLOCKER_PROTOCOL.md); do not silently weaken a promise. The older handoff's call to start coding does not override this request's independent planning review gate.

## Runtime and component boundaries

The engine owns the database and queue. The desktop reads actual persisted projections and sends validated commands through a narrow local transport. Use an authenticated Windows named pipe with current-user access controls as the initial transport; an authenticated loopback equivalent is acceptable if tested for cross-origin and unauthorized local access. Do not expose a generic shell or database channel to the renderer.

Inside the engine, ordinary modules handle source intake, versioned requirements, scheduling, worker eligibility, document brokerage, subprocess/result handling, artifact verification and persistence. Native OpenCode reasoning decides work strategy and useful delegation; deterministic code gates authority and durable transitions. No distributed job system is needed. Source and submission adapters use separate capability handles and credential scopes. The submission executor may be a tightly isolated module/process; credentials and mutation functions must never be supplied to the source reader or general workers.

Windows process supervision starts one engine per profile. Closing a window leaves that engine running; explicit quit/pause stops new work and checkpoints active work. A tray/supervisor restarts the engine on recoverable failure with backoff. Login startup is opt-in in the polished release. No work occurs while the machine is off.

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
| [M1](MILESTONES/01-free-artifact-and-recovery.md) | Plan approved; authorized developer environment | Sanitized packet → real free-only OpenCode run → substantive DOCX → rubric/render checks → durable restart → actual desktop preview; no school-write capability |
| [M2](MILESTONES/02-autonomous-continuity.md) | M1 complete | Unattended new/changed packet intake, adaptive native lead, durable scheduling, multi-week dependencies, sourced memory, safe takeover/revision |
| [M3](MILESTONES/03-sources-and-understanding.md) | M2; authorized source access or explicit import fallback | Source-aware multi-course discovery including Stream/PDF, source changes and coverage; actual connected read proof if available |
| [M4](MILESTONES/04-desktop-and-formats.md) | M2; integrate M3 coverage as available | Premium accessible Today/Folio/Needs you/Upcoming, additional formats, Windows lifecycle/packaging and install recovery |
| [M5](MILESTONES/05-supported-workforce.md) | M2; M4 capability/preferences UI | Supported browser-chat packet/result proof or verified unavailable status and complete OpenCode fallback; optional explicitly enabled Codex |
| [M6](MILESTONES/06-submission-and-release.md) | M1–M5 gates or explicitly recorded external capability gaps | Three submission policies; trusted mock/test destination, receipt/reconciliation; complete first-release Windows evidence |

Within a milestone task prerequisites are explicit. M4 and early M5 capability investigation may proceed after their shared M2 interfaces without waiting for live school authentication. M6 policy/mock work may proceed after M2, but release validation integrates all milestones. A blocked live account does not block unrelated local work and never counts as live success.

M1 is the earliest meaningful checkpoint, including a minimal real desktop view because PRD §3 and TDD §3 require it. It is deliberately larger than scaffolding: tasks M1-01 through M1-07 are not individually the milestone proof. M2 expands the continuous proactive workflow; M3 connects it to real academic sources. Neither an import-only demo nor a pretty dashboard is the full release.

## Verification and evidence

Write targeted deterministic tests for boundaries that can be asserted: model eligibility, source identity/coverage, revision invalidation, atomic file publication, leases, ownership, IPC and submission policy. Add process-level failure tests for crash recovery and ambiguous mutation. Browser/UI tests exercise real app state. Live inference/account checks are separately labeled and never run silently in CI.

Every task uses a small failing behavioral test where appropriate, the smallest implementation, a passing check, integration evidence and a focused commit. Test/packaging scripts introduced by M1-01 are proposed commands until created and run. See [BASELINE.md](BASELINE.md) for commands that actually exist now. A failure is evidence, not permission to bypass a gate.

For each milestone save a concise evidence manifest with commit, environment versions, input hashes, source kind, actual commands and exit codes, artifact hashes/paths, verification findings, restart scenarios and unsupported features. Runtime private artifacts/logs stay outside Git; commit only sanitized fixture/evidence summaries. Use the complete acceptance mapping in [TRACEABILITY.md](TRACEABILITY.md), including negative cases. No pass solely from a model's narrative.

## Risks and bounded investigation

| Risk / prerequisite | Owning task | Resolution and fallback |
|---|---|---|
| Installed OpenCode lacks older discovery flags; merged/hidden routes uncertain | M1-02 | Inspect installed version/help/config implementation; use supported structured route, prove overrides or disable unverifiable routes; WAITING_MODEL otherwise |
| Free models disappear or require unavailable entitlement | M1-02, M1-07 | Refresh, preserve checkpoint, choose another eligible model or wait; never pay |
| Native tool permissions do not confine shell/files/network | M1-03 | Restrict reachable tools and mediated research; test denied attempts outside workspace/against credentials; block affected execution if enforceability fails |
| School OAuth/Stream/comments/Drive coverage incomplete | M3-01–M3-03 | Authorized alternate read method or labeled sanitized import; show per-surface gaps, never claim nothing due |
| Browser-chat unattended invocation or artifact return unsupported | M5-01–M5-03 | Capability probe and real supported round trip; fail visibly and fall back to OpenCode; no prohibited consumer scraping |
| Classroom turnIn developer-project constraint | M6-02 | Verify exact authorized route; permitted synthetic destination or explicitly synthetic mock; production destination remains manual if unsupported |
| Render/tool native dependencies missing on Windows | M1-04, M4-03 | Choose free supported generator/renderer, package or document prerequisites; no quality pass until actual render/content inspection |
| Human edits/source updates race with worker/submission | M2-03, M6-02 | Compare-and-swap revision/hash/ownership, immutable candidate, recheck before action, retain conflicts |
| SQLite/filesystem crash consistency and orphan processes | M1-01, M1-07, M4-04 | Durable staging/publish journal, leases/fencing, restart reconciliation; Windows kill tests |
| Existing developer fixture requires Windows symlink privilege | M1-01 | Track existing EPERM separately; ordinary engineering fix or documented Developer Mode/manual procedure; never describe baseline suite as green |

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

P1 remains draft until actual review or explicit owner approval identifies a commit. Record findings and dispositions, then request re-review for material changes. Do not begin implementation merely because these files or their planning commit exist.
