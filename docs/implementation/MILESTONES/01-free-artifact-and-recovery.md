# M1 — Real free-only artifact, desktop review and restart

**Status: DRAFT — AWAITING INDEPENDENT REVIEW; P1.**

**Goal:** A real eligible OpenCode run turns a sanitized assignment packet into a substantial editable DOCX with rubric/render evidence, saved state, a useful desktop view and demonstrated failure recovery.

**Architecture / stack:** Electron/React/TypeScript, separate Node/TypeScript engine, SQLite/local files, installed-version OpenCode adapter; existing free document generation/render tools.

**Spec:** PRD P-02–P-08, §3; SDD §§2–5A, 6, 8; TDD §3 and IDs mapped below; Issue #1 goals 1, 2, 6. Apply [master constraints](../MASTER_PLAN.md#global-constraints) and [shared contracts](../CONTRACTS.md).

## Starting conditions and file map

Independent approval names a plan commit. Read [BASELINE](../BASELINE.md): there is no application manifest/source yet. Existing files that may change: app READMEs, tests README, BUILD_STATUS; developer fixture remediation only if needed. All source/test paths below are **proposed**. M1-01 creates and documents executable scripts before later tasks use them. The M1 fixture is explicitly synthetic; no school credentials or writes are needed. User authorization/provider eligibility is still required for live inference.

Proposed locations: `apps/agent/src/{store,engine,workers,documents,artifacts,transport}`, `apps/desktop/{electron,src}`, `packages/contracts/src`, `tests/{fixtures,integration,unit,e2e}`, root `package.json`, TypeScript configs and lockfile. Runtime data/evidence belongs outside the checkout. Organize equivalent cohesive modules if this reduces friction.

## Review focus

1. An installed V2 CLI may not expose a trustworthy complete effective route; M1-02 must block unverifiable inference.
2. Worker output may contain malicious paths, commands or secrets; M1-03 validates and confines execution.
3. A readable DOCX may omit a mandatory rubric criterion or contain false citations; M1-04/05 check substance.
4. Crash between filesystem and SQL writes may leave a false completed job; M1-01/07 reconcile publication.
5. Closing the window may accidentally kill the engine; M1-06/07 exercise actual Windows processes.

## M1-01 — Runnable storage and process foundation

**Objective / prerequisites:** Create the smallest runnable engine and schema needed for the packet-to-artifact slice; approved plan and Node/Git available. No inference.

**Files:** Create proposed root manifest/lockfile/config, `packages/contracts/src/index.ts`, `apps/agent/src/{main.ts,store/database.ts,store/migrations/001-initial.sql,store/publication.ts}`, `tests/integration/store-recovery.test.ts`; update existing READMEs.

**Interfaces:** Implement work/project/observation/checkpoint/artifact records and versioned migrations from CONTRACTS. Export store operations used by `enqueueWork`, `checkpoint` and `publishCandidate`. Engine accepts an explicit profile root and shuts down cleanly.

- [ ] Select supported Electron/Node/TypeScript and SQLite driver versions; verify Windows compatibility before locking packages. Prefer direct SQL and one writer; do not add an ORM or queue service without need. Check the eventual Electron ABI boundary: engine SQLite runs under its own Node runtime, not accidentally under an incompatible Electron native ABI.
- [ ] Create scripts **proposed until implemented**: `typecheck`, `test:unit`, `test:integration`, `test:e2e`, `build`, `dev`, `smoke:free`. Document which requires live authorization. Do not let default tests trigger inference or school access. Use a TypeScript-capable runner such as Vitest if selected; scripts name actual test targets.
- [ ] Write failing tests for migration from empty DB, repeated migration, unique project/revision enqueue, cross-profile lookup denial, aborted transaction and incomplete publication journal recovery. Add only schema needed for this slice; reserve compatible fields for later contracts.
- [ ] Implement durable SQLite transactions, foreign keys, private profile directory and staged file publication/reconciliation. Disk failure returns a typed failure and retains the prior artifact. Put secrets outside DB/project data.
- [ ] Launch the headless engine, persist a fixture work order/checkpoint, exit, reopen and read identical IDs/revisions. Record command/output and database location.
- [ ] Reproduce the existing bootstrap fixture EPERM. Diagnose separately; a Windows-compatible fixture/junction change with a meaningful regression test is an ordinary fix, but do not change machine security settings silently. If unresolved, record this known tooling failure alongside product checks rather than claiming a green repository suite.

**Verification / acceptance:** Run newly implemented targeted storage tests and typecheck; engine launch/reopen must show identical persisted fixture state, no phantom published file and no duplicate enqueue. Capture actual scripts and exit codes.

**Security / escalation:** No credentials or school adapters in the foundation. Escalate if selected storage/runtime cannot preserve crash consistency or requires paid infrastructure.

**Downstream:** M1-02/03 consume versioned contracts; M1-06 consumes store projections. Commit this coherent foundation without claiming M1 done.

## M1-02 — Installed-version catalog and full effective free-route gate

**Objective / prerequisites:** Produce `checkRoute` evidence for every model route before inference; M1-01.

**Files:** Create `apps/agent/src/workers/opencode/{capabilities.ts,catalog.ts,configuration.ts,eligibility.ts}`, `tests/fixtures/opencode/` sanitized version/help/catalog/config cases, `tests/unit/free-route.test.ts`.

**Interfaces:** `checkRoute(RouteRequest)` → EligibleRoute or RouteBlocked. Evidence binds executable version, effective configuration digest, provider/account identity, all route purposes, costs, entitlement and freshness.

- [ ] Inspect installed `--version`, command help and supported config/structured provider interfaces without inference. Baseline V2.1.4 help does not list models refresh/verbose; older SDD examples are conditional. Verify a supported method, not a guessed flag. Capture small redacted samples and version bounds; unsupported versions fail clearly.
- [ ] Determine configuration precedence, environment overrides, global/project plugins, agent defaults, subagents, helpers, title/summary/compaction and provider fallbacks from version-matched docs and installed behavior/source when necessary. Do not dump secret-bearing configuration. Identify how each route is explicitly eligible, overridden or safely disabled. Primary `--model` alone cannot pass.
- [ ] Build a dedicated runtime workspace/config/home profile with the minimum permitted provider authentication. Verify whether isolation environment variables actually suppress inherited configuration/plugins in this version. Remove developer Superpowers discovery and paid/provider tool credentials from runtime reach; do not copy the developer launcher.
- [ ] Parse live enabled models through the supported interface. Store exact IDs/capabilities and zero input/output/cache/other applicable charge evidence for the account. Names and cached historical prices are insufficient. Unknown/conflicting prices or unenforceable hidden routes return UNKNOWN_COST/UNVERIFIED_CONFIG before any call.
- [ ] Write tests for absent/nonzero/conflicting prices, paid inherited helper/subagent, config mutation after check, expired evidence, wrong account, missing tool/image capability, empty catalog and model removal. A route digest mismatch forces another check. A compatibility fixture must distinguish V1/V2 field names instead of treating them interchangeably.
- [ ] Probe catalog/config availability on the authorized machine, then show eligible IDs and reasons or honest WAITING_MODEL. Refresh on startup/expiry/provider errors via the supported mechanism; retain the last checkpoint. Record evidence source/time and unresolved route limitations.

**Verification / acceptance:** Targeted eligibility tests pass; a forged free primary with a paid/unknown helper cannot reach the runner. Live eligibility is recorded separately from fixtures. If complete enforcement cannot be demonstrated, live execution remains blocked; no fake proof.

**Security / escalation:** Never install credits, enable a paid default, run `--auto` as a bypass or log tokens. Escalate a missing enforceable route/config boundary with exact version and options attempted.

**Downstream:** M1-03 must accept only a current EligibleRoute; M1-07 uses refreshed eligibility during failover.

## M1-03 — Scoped packet and native worker execution

**Objective / prerequisites:** Run a native agent on scoped input with durable events; M1-01/02.

**Files:** Create `apps/agent/src/documents/{broker.ts,packet.ts}`, `apps/agent/src/workers/opencode/{runner.ts,events.ts,permissions.ts}`, `tests/unit/packet-policy.test.ts`, `tests/integration/worker-boundary.test.ts`, `tests/fixtures/assignments/report/`.

**Interfaces:** `buildPacket`, `runWorker` and `WorkerEvent` from CONTRACTS. The native OpenCode lead decides reasoning/research/delegation inside the eligible route and allowed tools.

- [ ] Create a substantive synthetic assignment: e.g. a sourced 1,000-word comparison with section/citation rubric, supplied public references, one table and formatting constraints. Include full instructions/rubric and explicit synthetic provenance. Keep it academically meaningful but exclude invented personal experience.
- [ ] Build a packet manifest of original/extracted document hashes, requirement revision, destination scope and exclusions. Grant relevant local files under standing authority; include full rubric and needed prior context, no universal tiny prompt cap. Reject unrelated files/credentials and route-denied egress.
- [ ] Implement non-shell subprocess invocation with argument arrays, explicit installed-supported model/agent/format options and dedicated cwd/environment. Confirm Windows executable/shim invocation without constructing arbitrary shell text from source content. Collect bounded event streams/stderr/exit, handle malformed JSON/events and save sanitized failure details.
- [ ] Verify actual native permissions and reachable tools. Permit task-workspace generation and mediated read-only research; deny school mutations, credential/global-file access, unrelated network tools/MCP and arbitrary shell escape. If unrestricted shell cannot be constrained, expose narrowly scoped tools or an appropriate OS boundary; cwd is never the security proof.
- [ ] Persist attempt IDs, route/packet digests, stage changes and usable checkpoints. Worker claims are candidates until trusted code verifies paths/hashes/content. Kill/cancel signals terminate the process tree and fence late events.
- [ ] Test path traversal/reparse escapes, source prompt injection, attempts to read a fake secret, reach a school write endpoint, invoke a paid tool and publish to a user-owned file. Use local synthetic sentinels, not real accounts. Confirm each is denied outside the model's discretion.

**Verification / acceptance:** Contract/event and boundary tests pass; real authorized eligible worker emits recoverable progress and candidate files in private workspace. Missing live eligibility blocks only the live proof, not deterministic test work.

**Security / escalation:** Full raw prompts/config stay private. Escalate if the actual tool surface cannot enforce required restrictions.

**Downstream:** M1-04 receives candidate content, M1-05 consumes provenance; later browser adapters reuse packet brokerage.

## M1-04 — Editable DOCX generation and render validation

**Objective / prerequisites:** Turn worker-authored substantive content into an editable document and real page renders; M1-03.

**Files:** Create `apps/agent/src/artifacts/{docx.ts,render.ts,validate.ts}`, `tests/integration/docx-roundtrip.test.ts`, malformed/long-content fixtures.

**Interfaces:** Candidate manifest includes source content, generator/renderer version, DOCX path/hash and render outputs; `verifyArtifact` later combines these findings.

- [ ] Select a maintained free DOCX generator (for example `docx` if its current API/platform fit) and a genuinely available free renderer, such as a tested LibreOffice headless installation. Validate licensing, installation and executable paths. Do not assume Word/LibreOffice is installed. Preserve editable DOCX plus source content; PDF/page images are previews, not replacements.
- [ ] Write integration tests for headings/table/references, Unicode, long paragraphs, page breaks and corrupt/empty package. Generate a fixture, reopen its Office structure, extract meaningful text and render it through the selected tool. Assert required sections and no missing table content.
- [ ] Map worker content into a normal document with consistent styles/margins. Do not count a template filled with boilerplate as substantive model output. Record actual worker-derived content and transformation provenance.
- [ ] Run structural validation and render every page. Inspect layout/readability, clipping, page overflow, citations and table breaks through actual rendered images or a suitable visual review route. A renderer exit 0 alone is insufficient. Feed findings back into a revision, preserve prior candidate and render again when changed.
- [ ] Handle renderer unavailable/timeouts and locked/corrupt files as visible failed/unknown checks, not PREPARED_PRIVATE. Document Windows renderer setup and limit parallel processes to avoid profile/lock contention.

**Verification / acceptance:** Generated DOCX opens in a real compatible editor/renderer, remains editable and has inspected render evidence with no unresolved material layout finding. Run targeted format tests; record commands and actual page outputs privately.

**Security / escalation:** Treat document content as untrusted; never execute macros or external embedded commands. Escalate no viable zero-cost Windows render path.

**Downstream:** M1-05 can judge substantive readiness; M1-06 shows these real previews.

## M1-05 — Rubric verification and atomic final publication

**Objective / prerequisites:** Publish only a current, meaningfully checked artifact; M1-01/04.

**Files:** Create `apps/agent/src/artifacts/{verify.ts,publish.ts}`, `tests/unit/rubric-report.test.ts`, `tests/integration/publication.test.ts`.

**Interfaces:** `verifyArtifact`, VerificationReport and `publishCandidate`; criterion results locate evidence in artifact sections/pages and sources.

- [ ] Parse explicit rubric criteria into stable IDs with source spans. Preserve ambiguities instead of inventing grading rules. Add deterministic checks for required sections/length/tables and reference syntax; use the eligible native agent or permitted tools for substantive criterion/fact review.
- [ ] Require located content evidence for each criterion; flag unsupported claims/citations and distinguish inaccessible reference from verified reference. Check any calculations independently. Self-review is labeled as such; use another eligible reviewer when useful, not as a fixed mandatory swarm.
- [ ] Test a well-formed document with a missing required argument, fake citation and unreadable rendered table: these must fail or remain UNKNOWN rather than pass for existence. Test a corrected document with located rubric evidence. Quality findings drive scoped revision without an arbitrary universal two-pass cap; repeated nonprogress becomes a recorded blocker.
- [ ] Publish immutable version plus checks/render references using M1-01's journal and compare-and-swap requirement/hash/ownership fields. Preserve candidate/prior version on conflict; mark PREPARED_PRIVATE only after successful durable publication. A useful incomplete draft can be shown with explicit incomplete status.
- [ ] Save a concise preparation brief: output path, actual checks, rubric findings, limitations and next action. This is optional review information, not an approval requirement for ordinary local work.

**Verification / acceptance:** Targeted negative/positive quality and publication tests pass; real run includes criterion report, actual DOCX/render hashes and honest limitations. Reopen store and resolve the same immutable final artifact.

**Security / escalation:** Never infer student facts or academic permission from model confidence; escalate requirements whose mandatory human input cannot be supplied.

**Downstream:** M1-06 projects final state; M2 revisions and M6 preflight rely on revision/hash identity.

## M1-06 — Minimal real desktop and independent engine lifecycle

**Objective / prerequisites:** Show actual work and artifact in a usable desktop, with pause/revision; M1-01/05.

**Files:** Create `apps/agent/src/transport/server.ts`, `apps/desktop/electron/{main.ts,preload.ts,engine-supervisor.ts}`, `apps/desktop/src/{App.tsx,Today.tsx,Folio.tsx}`, `tests/integration/ipc.test.ts`, `tests/e2e/first-artifact.test.ts`.

**Interfaces:** Authenticated profile-scoped transport queries/commands from CONTRACTS; renderer never receives database/shell/credential handles.

- [ ] Start/attach one independent engine per profile through a tested supervisor. Use an ACL-protected named pipe or equivalent authenticated loopback transport. Renderer is sandboxed, context-isolated and uses a narrow preload bridge. Reject malformed, unauthorized and cross-profile commands.
- [ ] Render Today task state and Folio requirements, real preview, file location, checks and known gaps. Open only allowlisted user artifact paths in the trusted editor handler. Display imported/synthetic source status. No theatrical metrics or submitted labels.
- [ ] Implement pause/resume and request-revision with expected record versions; optional inspection never blocks preparation. Show WAITING_MODEL and actionable failure reasons. Basic keyboard navigation/focus works before M4 polish.
- [ ] Test queries against actual persisted fixtures plus the real run's artifact. Exercise unauthorized IPC, arbitrary open-file path, stale command and two-window attachment. Close the window while work runs and reopen it to observe continuing engine state.

**Verification / acceptance:** Electron launches through the created dev/build procedure; UI displays the same artifact/hash/stage as store and shows its genuine render. The separate engine survives window close. Record manual Windows evidence in addition to automated IPC/UI checks.

**Security / escalation:** No generic renderer IPC to run commands or school actions. Escalate if lifecycle/transport would expose private data.

**Downstream:** M4 extends this UI instead of rebuilding a mock dashboard.

## M1-07 — Integrated live proof and fault recovery

**Objective / prerequisites:** Prove the entire milestone with real inference and recoverable state; M1-01–06.

**Files:** Create `tests/integration/restart.test.ts`, proposed authorized `tools/smoke/free-artifact.ts`, sanitized evidence summary under `docs/implementation/evidence/`; update existing BUILD_STATUS only with observed results.

**Interfaces:** Use the same production eligibility/packet/runner/store paths as the app; smoke tooling cannot bypass gates.

- [ ] Run deterministic checks and build first. In an authorized free-only profile, import the synthetic packet once, execute actual eligible OpenCode, produce/render/check/publish the substantive DOCX and display it. Record route evidence and actual execution IDs/output; a mocked model cannot satisfy this step.
- [ ] Kill the worker during generation. Restart from checkpoint with a fresh session and preserve useful output; no duplicate final version. Kill the engine after candidate staging and again around publication commit; reconcile the journal on restart.
- [ ] Inject model-not-found/rate-limit after a checkpoint. Refresh eligibility and switch to another verified free model if available; otherwise demonstrate WAITING_MODEL with intact work. Mark injected errors as injected, not actual provider disappearance.
- [ ] Remove all eligible routes in a controlled configuration. Assert no Codex/paid inference starts, no school mutation capability exists and artifact remains readable. Re-enable an eligible route and resume the actual next safe step.
- [ ] Close/reopen desktop and restart engine/Windows session as appropriate; record what was terminated and what continued. Verify actual hashes, requirement revision, next action and failure classification after each restart. Test disk-full/access-denied with controlled fault injection while preserving the prior artifact.

**Verification / acceptance:** All first-slice proofs exist: genuine free-only run, editable artifact, substantive rubric/render evidence, useful desktop, restart, no unconfigured writes/paid routes. Deterministic crash tests and real run evidence are separately labeled. If live inference cannot pass eligibility, M1 remains incomplete even if scaffolding passes.

**Escalation:** Missing eligible route is a recoverable external blocker; unsafe cost/isolation shortcuts are forbidden. Preserve local implementation and continue unrelated work using BLOCKER_PROTOCOL.

**Downstream:** M2 begins from a verified usable artifact/store/runner, not an unproven interface collection.

## Integration checkpoint, evidence and handoff

Run the created typecheck/unit/integration/build scripts, then Windows desktop and authorized live smoke procedures. TDD focus: OC-01–09, COST-01/02, FILE-01, QUALITY-01/02, MEMORY-01/02, WINDOW-01/02, SUBMIT-01, SECURITY-01, UI-01/02. Record the bootstrap failure separately until fixed.

Exit only with M1-07 evidence and no unresolved first-slice safety/quality failure. Handoff records selected package/runtime versions, exact scripts, isolated configuration method and full route evidence, sanitized packet identity, private artifact/checkpoint paths, process lifecycle, remaining integration gaps and next task M2-01. Do not claim source/browser/submission integration from this sanitized local proof.
