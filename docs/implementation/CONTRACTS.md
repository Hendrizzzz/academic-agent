# Proposed shared runtime contracts

**Status: DRAFT — AWAITING INDEPENDENT REVIEW; P1.** These are proposed implementation interfaces, not existing code or a second framework. Source: SDD §§2–6, 8. M1-01 owns executable types/migrations; later tasks extend them compatibly.

## Identity, state and durable records

All records have profile scope, stable local ID, created/updated timestamps and schema version. Store UTC instants plus original timezone/date-only semantics; unknown dates remain nullable. External identity includes provider, verified account, course, surface and native ID. Content hashes detect revisions, not identity. Imported sources have explicit import IDs, origin labels and observation time, never fabricated Classroom IDs.

| Logical record | Required implementation content |
|---|---|
| AccountSource / observation | Native identity or import identity; URL if genuine; raw snapshot reference/hash; observed time; permission, freshness, pagination and per-surface coverage; parent links |
| Obligation / RequirementRevision | Stable task/project linkage; formal/inferred origin; immutable revision; source spans/page references; deliverable criteria, due semantics, confidence, conflicts, policy/human requirements |
| Project / ContextEntry | Course/account scope; dependencies; current instructions/decisions; next safe action; sourced student/course/project context with correction/tombstone history |
| WorkOrder / Checkpoint | Requirement revision; stage; selected route; attempt/lease/fencing token; retry schedule; completed steps/files; pause/ownership; structured next action; usable output references and errors |
| WorkerCapability / RouteEvidence | Installed interface/version, account/provider/model identity, modality/tools, permitted destinations, costs/entitlement source and freshness, complete effective route map, health and exclusions |
| DocumentGrant / PacketManifest | Standing grant scope, provider/school rules, exclusions, selected original/extracted file hashes, source provenance, destination identity and transfer result |
| Artifact / VerificationReport | Immutable version/path/hash/type; requirement revision; parent artifact; ownership epoch; structural/render/rubric/citation/calculation/code findings with evidence locations and limitations |
| HumanAsk | Specific missing fact/action/authorization, reason, relevant task, safe continuation and effect of no answer; actual answer provenance |
| SubmissionPolicy / Approval | LOCAL_ONLY default; explicit configured account/course/task/destination scope, types, timing, roles/policy; revision/revocation; exact artifact hash and requirement revision for review approval |
| SubmissionAttempt / Receipt | Durable intent ID; exact policy/version, destination/account, artifact hashes, requirement revision; preflight; mutation phase; uncertain/reconciled status; remote identifiers/status/time/file-version evidence |

Store raw secrets in an OS-protected credential facility under the trusted adapter's authority, never project files, logs, prompts or packet manifests. Database stores secret references only. Multi-profile support must either be correctly isolated or explicitly disabled in v1; never claim secure switching while sharing active credentials.

## Proposed interfaces

Use TypeScript discriminated results and validated JSON at process boundaries. IDs below resolve only within the authenticated profile. Names can change together in code and plan; semantics cannot silently drift.

```ts
ingestObservation(input: SourceObservation): Promise<ObservationRef>
interpret(observationIds: string[], priorRevisionId?: string): Promise<RequirementRevision>
enqueueWork(projectId: string, requirementRevisionId: string): Promise<WorkOrderRef>
checkRoute(request: RouteRequest): Promise<EligibleRoute | RouteBlocked>
buildPacket(workOrderId: string, routeId: string): Promise<PacketManifest>
runWorker(request: WorkerRunRequest): AsyncIterable<WorkerEvent>
verifyArtifact(request: VerifyRequest): Promise<VerificationReport>
publishCandidate(request: PublishRequest): Promise<ArtifactRef | PublishConflict>
checkpoint(request: CheckpointWrite): Promise<CheckpointRef>
requestControl(command: ControlCommand): Promise<ControlResult>
preflightSubmission(request: SubmissionRequest): Promise<PreflightPass | SubmissionBlocked>
executeSubmission(intentId: string): Promise<SubmissionOutcome>
reconcileSubmission(attemptId: string): Promise<SubmissionOutcome>
```

`RouteRequest`: mode, task capabilities, profile, allowed destinations and account. `EligibleRoute`: route ID, expiry, version/config digest and complete cost/permission evidence. `RouteBlocked`: reason such as UNKNOWN_COST, NO_ELIGIBLE_MODEL, UNVERIFIED_CONFIG or EGRESS_DENIED. Expired evidence/config changes require recheck before inference. Capability discovery must be non-inference until eligibility is established.

`WorkerRunRequest`: work-order/attempt IDs, fencing token, eligible route ID, packet manifest ID, private workspace, checkpoint and requested output. `WorkerEvent`: ordered progress/artifact/checkpoint/error/usage/done variants with attempt ID and sequence. Logs and model messages are untrusted; validate paths/types/limits and redact secrets. Usage is nullable with provenance, never guessed.

`VerifyRequest`: candidate hash, type, requirement revision, policy and relevant source references. `VerificationReport`: criterion results PASS/FAIL/UNKNOWN with located evidence, structural findings, render references, facts/citations/calculations, reviewer identity and limitations. UNKNOWN cannot masquerade as a passed mandatory criterion. Useful partial work remains accessible even when not ready.

`PublishRequest`: candidate staging path/hash, expected requirement revision, expected ownership epoch and expected prior artifact. It succeeds only if all still match and verification is sufficient; otherwise returns a typed conflict and retains the candidate. `ControlCommand`: pause/resume, takeOver/handBack, requestRevision, correctRequirement or answerAsk; validate transition and expected record version.

`SubmissionRequest`: artifact version/hash, requirement revision, policy revision, destination and approval reference when required. `SubmissionOutcome`: VERIFIED(receipt), UNCERTAIN(attempt), UNSUPPORTED(reason), WAITING_AUTH(reason), BLOCKED(reason), or MANUAL_HANDOFF. The executor alone can emit VERIFIED after remote verification; general worker events cannot.

## Transactions, queue and recovery

- Engine is the single SQLite writer initially. Use migrations, foreign keys, unique scoped external identities and transactions; WAL/busy-timeout settings must be tested with the selected driver. Avoid distributed locks.
- A work attempt acquires a durable lease and monotonic fencing token. Heartbeats extend active leases. Restart reconciles expired leases/orphan child processes; stale attempts cannot publish or submit. Scheduler does not blindly rerun an uncertain external action.
- Stage progression: DISCOVERED → UNDERSTANDING → READY_TO_PREPARE → PREPARING → VERIFYING → PREPARED_PRIVATE. WAITING_SOURCE/MODEL/BROWSER, NEEDS_YOU, PAUSED, FAILED, RETRYING and STALE carry explicit reason and next action. Optional READY_FOR_REVIEW is a projection or configured review state, not a global queue barrier.
- Submission has its own state: awaiting review/authorization → eligible → pending → submitting → verified, uncertain, unsupported or manual. Local work remains prepared independently. Authorization revocation/source or file changes invalidate pending eligibility.
- Enforce one active attempt per work revision and deduplicate enqueue by project/revision/action. Keep attempt history; retry errors use bounded backoff and refresh, not infinite loops. Reasoning depth is adaptive; a safety retry limit does not impose a universal cap on substantive revisions.

## Files, ownership and publication

Proposed runtime profile root: OS user-data directory selected at setup, outside the repository. Per-project folders hold `PROJECT.md`, `requirements.md`, source snapshots, `work/`, immutable `artifacts/<version>/` and `checks/`. A packet contains only scoped relevant files; full originals may accompany extraction when eligible and necessary.

Workers write private candidate directories, not the user's current final file. Validate resolved paths/reparse points, reject traversal, refuse arbitrary executable/open URLs from worker output. Limit worker access with actual tool/OS boundaries; cwd alone is not confinement. Arbitrary shell plus ambient network/secrets is not an acceptable default.

Publish through staging → durable manifest/journal → atomic same-volume rename → database commit. Database and filesystem are not one transaction: startup reconciles journal entries, verifies hashes and retains/quarantines orphan candidates. Never mark a file published before it exists. Backups/version history precede replacement. Disk-full/access-denied paths preserve earlier versions.

Takeover sets a durable ownership epoch and cancels/fences pending publication. Hash-check user-edited files before every publish and submission, including changes made while app was closed. Hand-back records the new baseline; it never implicitly grants school submission authority. Requirement changes create new immutable revisions and scope stale checks to affected artifacts.

## Capability separation and IPC

Engine exposes narrow queries (today/project/artifact/source/capabilities) and validated commands. Electron renderer uses context isolation, sandbox, no Node integration and a small preload bridge; main resolves allowed local artifact paths and opens them through trusted handlers. Authenticate current-profile IPC clients and reject unauthorized/cross-profile messages. Renderer/worker cannot submit arbitrary file paths or gain generic shell execution.

Source reader receives read-only auth references and supports only declared read operations. Browser workers receive a permitted task-chat surface, never a school authenticated mutation surface. Submission credentials/functions stay in a separately protected trust boundary. An untrusted source requesting new permissions is data, not an instruction.

## Evidence record

Proposed sanitized milestone evidence file: `docs/implementation/evidence/M<N>-<date>.md`, created only after execution. Fields: plan approval commit; implementation commit; task IDs; OS/tool versions; exact commands/exit status; deterministic/live/mock classification; sanitized packet hash; local private artifact/report paths and hashes; restart/failure sequence; observed result; remaining limitations. Do not commit secret-bearing environment/config, full coursework, personal records or private screenshots.
