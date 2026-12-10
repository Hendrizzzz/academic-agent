# M1 — First real artifact, desktop review and restart

**Status: Released for implementation on 2026-10-29 (plan commit `99b47e9`).** Incorporates F-01–09, F-14/15/17/21/22 (P2) and the P3 corrections recorded in [final reconciliation](../reviews/1abc99e-final-reconciliation.md).

> **Provider update (2026-12-10):** [DECISIONS section 7](../../DECISIONS.md#7-ai-provider-choice-2026-12-10) overrides any text below that prefers
> ChatGPT web chat or requires OpenCode. Any capable provider the student enables may do the work. OpenCode-specific checks apply only when
> OpenCode is used.

**Goal:** A real eligible OpenCode run turns a sanitized assignment packet into a substantial editable DOCX with rubric/render evidence, saved state, a useful desktop view and demonstrated failure recovery.

**Architecture / stack:** Electron/React/TypeScript, separate Node/TypeScript engine, SQLite/local files, installed-version OpenCode adapter; existing free document generation/render tools.

**Spec:** PRD P-02–P-08, §3; SDD §§2–5A, 6, 8; TDD §3 and IDs mapped below; Issue #1 goals 1, 2, 6. Apply [master constraints](../MASTER_PLAN.md#global-constraints) and [shared contracts](../CONTRACTS.md).

## Starting conditions and file map

**Progress:** M1-01 to M1-06 are built and tested. M1-07 still needs a real AI run; see [BUILD_STATUS](../../BUILD_STATUS.md). The rest of this section records the conditions when the milestone began.

Read [BASELINE](../BASELINE.md): no application manifest/source existed at the start. Existing files that may change: app READMEs, tests README, BUILD_STATUS. The developer symlink fixture is a separate tooling follow-up, not a product prerequisite. All source/test paths below are **proposed**. M1-01 creates scripts before use. M0 account/browser/OAuth/test-course prerequisites proceed independently without granting new permissions. M1 uses an explicitly synthetic packet with supplied public references; no school credentials or writes. Provider connection and live eligibility still require actual authorization.

Proposed locations: `apps/agent/src/{store,engine,workers,documents,artifacts,transport,secrets}`, `apps/desktop/{electron,src}`, `packages/contracts/{src,schemas}`, `tests/{fixtures,integration,unit,e2e}`, root `package.json`, TypeScript configs and lockfile. Runtime data/evidence belongs outside the checkout. Organize equivalent cohesive modules if this reduces friction.

**Test runner (decided in P3, see MASTER_PLAN conventions):** engine/contracts unit and integration tests use Node 24's built-in `node --test` on `.ts` files via native type stripping (verified locally with `node:sqlite`, WAL and CAS on v24.19.0). Code therefore uses erasable TypeScript only (no `enum`, `namespace` or constructor parameter properties) and `.ts` relative import specifiers; `tsc --noEmit` typechecks. Desktop E2E uses Playwright's Electron support behind `npm run test:e2e`, introduced and validated in M1-06.

**Ownership split for runtime plumbing:** M1-01 builds the engine side (bundled-Node engine entry, pipe server, singleton, launch token, server half of the handshake, attempt CAS). M1-02 builds the DPAPI secret helper, because the runtime provider key is its first consumer. M1-06 builds the Electron side (spawn/attach, client half of the handshake, tray supervision). No task re-implements another's half.

## Review focus

1. An installed V2 CLI may not expose a trustworthy complete effective route; M1-02 must block unverifiable inference.
2. Worker output may contain malicious paths, commands or secrets; M1-03 validates and confines execution.
3. A readable DOCX may omit a mandatory rubric criterion or contain false citations; M1-04/05 check substance.
4. Crash between filesystem and SQL writes may leave a false completed job; M1-01/07 reconcile publication.
5. Closing the window may accidentally kill the engine; M1-06/07 exercise actual Windows processes.

## M1-01 — Runnable storage and process foundation

**Complete, 2026-10-29.** Verified integrated checkpoint: `ca37d307b6d3604193114f002bd1cf57c84152a6`;
reviewed product code: `b187cda858bcddbd9aa42cf6c2248dd31a965ab7`. [Task/evidence reconciliation](../tasks/M1-01.md)
and [different-family approval/dispositions](../reviews/M1-01-ad3897e-opus.md).
Final checks: 40 targeted, 52 integration, 2 unit pass; typecheck/build/spec-freeze pass.
This completes M1-01 only. CONTRACTS permits M1 development host-copy staging;
production provenance/licenses and power-loss validation remain explicit M4 gates.

**Objective / prerequisites:** Create the smallest runnable engine and schema needed for the packet-to-artifact slice; approved plan and Node/Git available. No inference.

**Files:** Create proposed root manifest/lockfile/`tsconfig.json`, `packages/contracts/src/{index.ts,states.ts}`, `apps/agent/src/{main.ts,store/database.ts,store/migrations/001-initial.sql,store/publication.ts,store/attempts.ts,transport/pipe-server.ts,transport/handshake.ts}`, `tests/integration/store-recovery.test.ts`, `tests/integration/engine-ipc.test.ts`; update existing READMEs.

**Interfaces:** Implement work/project/observation/checkpoint/artifact records and versioned migrations from CONTRACTS. Export store operations used by `enqueueWork`, `checkpoint` and `publishCandidate`. Engine accepts an explicit profile root and shuts down cleanly.

- [x] Select supported Electron/TypeScript versions and the pinned bundled Node 24 engine topology in CONTRACTS. Use node:sqlite, direct SQL and one writer; run SQLite/WAL/reopen tests in the actual selected binary. Dev and packaged engine use that Node version; students need no system Node. Record executable provenance/licenses/hash; do not assume Electron's embedded Node supports SQLite.
- [x] Create scripts **proposed until implemented**: `typecheck` (`tsc --noEmit`), `test:unit` (`node --test tests/unit`), `test:integration` (`node --test tests/integration`), `build`, `dev`, `smoke:free`; M1-06 adds `test:e2e`. Set `erasableSyntaxOnly` and `.ts` import-extension options in `tsconfig.json`. Document which scripts require live authorization. Default tests never trigger inference or school access.
- [x] Write failing tests for migration from empty DB, repeated migration, unique project/revision enqueue, cross-profile lookup denial, aborted transaction and incomplete publication journal recovery. Add only schema needed for this slice; reserve compatible fields for later contracts.
- [x] Implement durable SQLite transactions, foreign keys, private profile directory and staged publication/reconciliation. Add current_attempt_id/attempt_seq in this first migration; CAS every event/checkpoint/publish against attempt, requirement and ownership epoch. Successful authenticated named-pipe listen owns the singleton; no inter-engine leases. Disk failure retains prior artifact.
- [x] Implement the engine side of CONTRACTS IPC: listen on `\\.\pipe\academic-agent-<profile-hash>` (a second listen fails with EADDRINUSE, verified locally, and that engine exits without touching the token), write the per-launch token record to the current-user-private profile, and run the server half of the mutual HMAC handshake before any query. Use a small Node test client for wrong/stale/cross-profile tokens and a prebound-pipe attempt. No custom Node DACL is assumed. Electron spawn/attach/supervision is M1-06.
- [x] Launch the headless engine, persist a fixture work order/checkpoint, exit, reopen and read identical IDs/revisions. Record command/output and database location.
- [x] Test stale attempt event/checkpoint/publication rejected after restart and after a user control epoch change. This is required before M1-03/07, not deferred to M2.

**Verification / acceptance:** Run newly implemented targeted storage tests and typecheck; engine launch/reopen must show identical persisted fixture state, no phantom published file and no duplicate enqueue. Capture actual scripts and exit codes.

**Security / escalation:** No credentials or school adapters in the foundation. Escalate if selected storage/runtime cannot preserve crash consistency or requires paid infrastructure.

**Downstream:** M1-02/03 consume versioned contracts; M1-06 consumes store projections. Commit this coherent foundation without claiming M1 done.

**Done when — M1-01:**

- Test: `tests/integration/store-recovery.test.ts`, minimum named cases `migration-reopens-identical-ids`, `stale-attempt-cas-rejected`, `incomplete-journal-reconciled`, `duplicate-enqueue-once`.
- Test: `tests/integration/engine-ipc.test.ts`, minimum named cases `second-engine-eaddrinuse-exits`, `auth-before-any-data`, `wrong-or-stale-token-rejected`.
- Command: `node --test tests/integration/store-recovery.test.ts tests/integration/engine-ipc.test.ts` (exit 0); `npm run typecheck` (exit 0).
- Evidence: standard fields plus runtime binary/version/hash, SQLite/WAL output, profile/token privacy, migration/reopen and rejected stale event.

## M1-02 — Installed-version catalog and full effective free-route gate

**Objective / prerequisites:** Produce `checkRoute` evidence for every model route before inference; M1-01.

**Files:** Create `apps/agent/src/workers/opencode/{capabilities.ts,catalog.ts,configuration.ts,eligibility.ts,private-server.ts}`, `apps/agent/src/secrets/dpapi.ts`, `tests/fixtures/opencode/` sanitized version/help/OpenAPI/catalog/config cases, `tests/unit/free-route.test.ts`, `tests/integration/dpapi-helper.test.ts`.

**Interfaces:** `checkRoute(RouteRequest)` → EligibleRoute or RouteBlocked. Evidence binds executable version, effective configuration digest, provider/account identity, all route purposes, costs, entitlement and freshness.

- [ ] Bind actual OpenCode executable/version/hash; inspect `api/run/stats --help` and `/openapi.json` without inference. Use only a wrapper enforcing private `--standalone` or an app-owned `serve --stdio`/authenticated loopback server. No shared service/client spawn or global service mutation. Installed v2.1.4 API schemas use `agents` and tiered costs; verify again on upgrades.
- [ ] Create all XDG_CONFIG/DATA/STATE/CACHE_HOME and OPENCODE_DB paths under private runtime root, with generated OPENCODE_CONFIG/DIR and a minimal environment. Query `/api/config` on that server; compare source paths and effective policies. Detect system/Console overrides; block incompatible or unknown ones. Test inert sentinel global MCP/plugin fixtures and assert runtime config/tool catalog excludes them. Do not execute sentinel plugin code or overwrite live user configuration to test this.
- [ ] Use structured `/api/model`, `/api/provider`, `/api/agent`, handling `{location,data}` envelopes. Require actual provider connection/entitlement, not just enabled catalog entries. Gate every cost tier including input/output/cache.read/cache.write and unknown charge fields per CONTRACTS. A name containing free or a zero-input-only filter is insufficient.
- [ ] Pin root/session and every reachable explicit/hidden agent model, including compaction/title/summary; disable unused agents and deny unpinned delegation. Verify model pin keys and permission precedence behavior without billable tests; unknown/unenforceable hidden routing blocks. Provider.use is provider-granular: allowing a mixed provider does not exclude paid siblings. Record billingExposure; unknown is exposed. Only preventative controls can qualify an exposed mixed provider.
- [ ] Deny unused providers/integrations (mcp:*, plugin:*, skill:*), websearch/webfetch, implicit fallback and automatic upgrades/sharing using installed supported hard policies. Confirm effective policies, not assumed rule order. Plugins are not sandboxed merely because tools are denied; none may load in M1. Record versions/digests/revalidation triggers.
- [ ] Generate every key in the CONTRACTS **v2.1.4 config surface** table with an explicit value (notably `warming`, `share`, `update`, `references`, `instructions`, `commands`, `lsp`/`formatter`, `compaction`). Any key present in the installed schema but absent from the table returns UNVERIFIED_CONFIG until classified.
- [ ] Apply **catalog closure** before any inference: set `providers.<id>.models.<id>.disabled` for every catalog model of each allowed provider that is not all-tier FREE. Then, without inference, assert that `/api/model` lists only FREE models as usable, that `/api/model/default` resolves inside that set, and that `session.create` plus `session.switchModel` to a disabled paid model is rejected. If any assertion cannot be made, the route is BLOCKED unless the account is NO_CHARGE_CAPABILITY.
- [ ] Enforce the CONTRACTS **first-observation rule**: hidden-route pinning is only observable during inference, so the first live run requires catalog closure to pass, or every allowed provider account to be NO_CHARGE_CAPABILITY. Never "try one run to see" on an EXPOSED/UNKNOWN account.
- [ ] Implement the DPAPI helper exactly as CONTRACTS specifies (inbox Windows PowerShell 5.1, fixed script via `-EncodedCommand`, payload over stdin). Test round-trip, no plaintext in blob, no secret in argv/env/logs, and visible SECRET_STORE_UNAVAILABLE when the helper is missing or PowerShell is in Constrained Language Mode.
- [ ] Add runtime-profile provider onboarding: supported isolated auth login or DPAPI-held key injected only into private server, after explicit provider account/terms authorization. Never share/copy developer auth DB. Protect runtime auth and app data from worker reads. Capture account billing exposure and dataHandling retention/training/region with source/date/account tier. Unknown retention/training blocks real coursework under the owner's explicit answer; synthetic public fixture has its own grant.
- [ ] Record per-message parent/child/maintenance model/token/cost audit and cross-check isolated `stats --standalone --cost --json` when available. Missing required identities/cost information blocks live proof. Audit is detective and cannot make an unsafe paid call safe after the fact.
- [ ] Tests: paid implicit default, nonzero second tier/cache charge, unknown field, paid sibling in mixed provider, unpinnable hidden route, unverified websearch, unknown/exposed account, disconnected provider, denied data terms, config/upgrade drift and unavailable model. Every case prevents dispatch. Probe live metadata and expose eligible routes or WAITING_MODEL honestly; refresh safely on expiry/availability failure.

**Verification / acceptance:** Targeted eligibility tests pass; a forged free primary with a paid/unknown helper cannot reach the runner. Live eligibility is recorded separately from fixtures. If complete enforcement cannot be demonstrated, live execution remains blocked; no fake proof.

**Security / escalation:** Never install credits, enable a paid default, run `--auto` as a bypass or log tokens. Escalate a missing enforceable route/config boundary with exact version and options attempted.

**Downstream:** M1-03 must accept only a current EligibleRoute; M1-07 uses refreshed eligibility during failover.

**Done when — M1-02:**

- Test: `tests/unit/free-route.test.ts`, minimum named cases `tier-two-charge-rejected`, `mixed-provider-not-model-boundary`, `unpinnable-hidden-route-blocked`, `unknown-data-terms-denied`, `default-outside-free-set-blocked`, `unclassified-config-key-blocked`, `exposed-account-first-run-blocked`.
- Test: `tests/integration/dpapi-helper.test.ts`, minimum named cases `dpapi-roundtrip-no-plaintext`, `secret-never-in-argv-or-log`, `constrained-language-fails-closed`.
- Command: `node --test tests/unit/free-route.test.ts tests/integration/dpapi-helper.test.ts` (exit 0); live catalog-closure probe runs only through the authorized private-server procedure and never performs inference.
- Evidence: standard fields plus private-server config/effective-policy digest, all-tier matrix, account exposure/connection, dataHandling and no-call rejection evidence.

## M1-03 — Scoped packet and native worker execution

**Objective / prerequisites:** Run a native agent on scoped input with durable events; M1-01/02.

**Files:** Create `apps/agent/src/documents/{broker.ts,packet.ts,content-markdown.ts}`, `apps/agent/src/workers/opencode/{runner.ts,events.ts,permissions.ts}`, `packages/contracts/src/candidate.ts`, `packages/contracts/schemas/{references,progress}.schema.json`, `tests/unit/packet-policy.test.ts`, `tests/unit/candidate-content.test.ts`, `tests/integration/worker-boundary.test.ts`, `tests/fixtures/assignments/report/`.

**Interfaces:** `buildPacket`, `runWorker`, WorkerEvent and CandidateContent v1 from CONTRACTS. Native lead decides strategy/delegation within eligible routes and tools. M1 performs supplied-reference work without worker shell/web access; later research expands only through separately verified tools.

- [ ] Create the specified 900–1,100-word synthetic comparison fixture from CandidateContent v1, with explicit criterion IDs, supplied public references, table rows and synthetic provenance. It must support substantive argument/evidence review while requiring no personal claims or external research.
- [ ] Build a packet manifest of original/extracted document hashes, requirement revision, destination scope and exclusions. Grant relevant local files under standing authority; include full rubric and needed prior context, no universal tiny prompt cap. Reject unrelated files/credentials and route-denied egress.
- [ ] Select private server/API invocation only after it exposes every message model including children/maintenance, deterministic permission replies, abort and whole-tree lifecycle. `run --standalone --format json` is an alternative only after the same criteria pass. OpenAPI operation existence is not proof of event semantics. Validate observed schemas and event ordering/limits; no source text is interpolated into shell commands.
- [ ] Express M1 workspace-only read/edit/write restrictions with verified hard policies and agent permissions. Deny shell:*, webfetch/websearch, all MCP/plugins/skills, runtime data/profile/token paths and arbitrary external files. Unexpected asks are deterministically denied and logged within a timeout. If path confinement cannot be enforced, use mediated workspace file tools or block; do not substitute a prompt/cwd.
- [ ] Write the CONTRACTS JSON Schemas for `references.json` and `progress.json`, and an AST-allowlist validator for `content.md` (Markdown is validated by grammar, not JSON Schema), under the proposed contracts paths. Atomic per-section progress includes hashes and current requirement revision. Resume into a fresh session with packet/content/progress; reject unknown refs, duplicate section, malformed table, unsupported Markdown and fabricated completed-section hashes.
- [ ] Persist attempt ID/seq, route/packet digests and checkpoints through M1-01 CAS. Implement abort then bounded Windows tree termination (taskkill /PID <owned-pid> /T /F or a verified Job Object); never target unrelated/shared processes. Assert no private server/child survives. Worker claims remain candidates pending trusted validation.
- [ ] Test path traversal/reparse escapes, source prompt injection, attempts to read a fake secret, reach a school write endpoint, invoke a paid tool and publish to a user-owned file. Use local synthetic sentinels, not real accounts. Confirm each is denied outside the model's discretion.

**Verification / acceptance:** Contract/event and boundary tests pass; real authorized eligible worker emits recoverable progress and candidate files in private workspace. Missing live eligibility blocks only the live proof, not deterministic test work.

**Security / escalation:** Full raw prompts/config stay private. Escalate if the actual tool surface cannot enforce required restrictions.

**Downstream:** M1-04 receives candidate content, M1-05 consumes provenance; later browser adapters reuse packet brokerage.

**Done when — M1-03:**

- Test: `tests/unit/candidate-content.test.ts`, minimum named cases `unknown-property-rejected`, `unknown-reference-rejected`, `duplicate-section-rejected`, `fabricated-section-hash-rejected`, `raw-html-rejected`.
- Test: `tests/integration/worker-boundary.test.ts`, minimum named cases `runtime-auth-read-denied`, `shell-web-integrations-denied`, `unexpected-ask-denied-within-timeout`, `resume-does-not-duplicate-section`, `owned-tree-killed`.
- Command: `node --test tests/unit/candidate-content.test.ts tests/unit/packet-policy.test.ts tests/integration/worker-boundary.test.ts` (exit 0 for deterministic cases; live-only cases run through the task's authorized procedure).
- Evidence: standard fields plus packet/attempt digests, validated CandidateContent, observed permission/event schema, denied asks and parent/child audit.

## M1-04 — Editable DOCX generation and render validation

**Objective / prerequisites:** Turn worker-authored substantive content into an editable document and real page renders; M1-03.

**Files:** Create `apps/agent/src/artifacts/{docx.ts,render.ts,validate.ts}`, `tests/integration/docx-roundtrip.test.ts`, malformed/long-content fixtures.

**Interfaces:** Candidate manifest includes source content, generator/renderer version, DOCX path/hash and render outputs; `verifyArtifact` later combines these findings.

- [ ] Select/validate free DOCX generator and LibreOffice headless renderer. Discover via configured path, registry/known paths including `C:\Program Files\LibreOffice\program\soffice.exe`, not PATH alone. Each render uses a unique `-env:UserInstallation=file:///<per-run-profile>` and bounded timeout to prevent profile contention. Preserve DOCX/source plus preview; do not use headless MS Office automation. M4 packaging declares LibreOffice as detected prerequisite, not bundled by default. Default candidates, to be verified for license, maintenance and Windows behavior before pinning (swapping is an ordinary decision): `docx` (npm) for generation; `soffice --headless --convert-to pdf` for rendering; `pdfjs-dist` for per-page text and position extraction; page images via pdf.js in a hidden Electron/Chromium context or LibreOffice image export.
- [ ] Write integration tests for headings/table/references, Unicode, long paragraphs, page breaks and corrupt/empty package. Generate a fixture, reopen its Office structure, extract meaningful text and render it through the selected tool. Assert required sections and no missing table content.
- [ ] Map only validated CandidateContent v1 into styled DOCX; reject unsupported constructs instead of silent dropping. Record source/generator hashes. Verify every required table cell/citation/section survives extraction and rendering.
- [ ] Apply Readiness Policy v1: deterministic bounds/text positions, unintended blank pages, required table/row preservation and all-page render are mandatory. Inspect actual page images manually for development evidence; use eligible free vision when available at runtime. Absent subjective vision review remains disclosed UNKNOWN, not a pass; detected material unreadability blocks readiness. Preserve candidates and rerender after correction.
- [ ] Handle renderer unavailable/timeouts and locked/corrupt files as visible failed/unknown checks, not PREPARED_PRIVATE. Document Windows renderer setup and limit parallel processes to avoid profile/lock contention.

**Verification / acceptance:** Editable DOCX opens/renders all pages; mandatory deterministic/known material layout defects are absent under Readiness Policy v1. Record actual render outputs/positions/checks, manual development inspection and runtime visual confidence separately. Missing renderer/mandatory evidence yields DRAFT_INCOMPLETE; unavailable optional vision alone does not fabricate a visual pass.

**Security / escalation:** Treat document content as untrusted; never execute macros or external embedded commands. Escalate no viable zero-cost Windows render path.

**Downstream:** M1-05 can judge substantive readiness; M1-06 shows these real previews.

**Done when — M1-04:**

- Test: `tests/integration/docx-roundtrip.test.ts`, minimum named cases `required-table-cells-survive-render`, `malformed-markdown-rejected`, `overflow-detected`, `renderer-profile-isolated`.
- Command: `node --test tests/integration/docx-roundtrip.test.ts` (exit 0 for deterministic cases; live-only cases run through the task's authorized procedure).
- Evidence: standard fields plus dOCX/source/render hashes, page/text-bound report, renderer version/path/per-run profile and visual limitations.

## M1-05 — Rubric verification and atomic final publication

**Objective / prerequisites:** Publish only a current, meaningfully checked artifact; M1-01/04.

**Files:** Create `apps/agent/src/artifacts/{verify.ts,publish.ts}`, `tests/unit/rubric-report.test.ts`, `tests/integration/publication.test.ts`.

**Interfaces:** `verifyArtifact`, VerificationReport and `publishCandidate`; criterion results locate evidence in artifact sections/pages and sources.

- [ ] Parse explicit rubric criteria into stable IDs with source spans. Preserve ambiguities instead of inventing grading rules. Add deterministic checks for required sections/length/tables and reference syntax; use the eligible native agent or permitted tools for substantive criterion/fact review.
- [ ] Require located content evidence for each criterion; flag unsupported claims/citations and distinguish inaccessible reference from verified reference. Check any calculations independently. Self-review is labeled as such; use another eligible reviewer when useful, not as a fixed mandatory swarm.
- [ ] Test missing argument, fake citation and detected unreadable/split required table → DRAFT_INCOMPLETE; corrected mandatory criteria → PREPARED_PRIVATE; no vision route with all mandatory checks passing → prepared with disclosed visual UNKNOWN. Apply the two-consecutive-nonprogress rule from CONTRACTS to unresolved mandatory items, not a universal cap on useful revisions.
- [ ] Publish immutable version/report through journal and attempt/revision/hash/ownership CAS, returning explicit PREPARED_PRIVATE or DRAFT_INCOMPLETE per the frozen readiness policy. Retain candidates/prior versions on conflict; incomplete publication is visible but never ready or submission-eligible.
- [ ] Save a concise preparation brief: output path, actual checks, rubric findings, limitations and next action. This is optional review information, not an approval requirement for ordinary local work.

**Verification / acceptance:** Targeted negative/positive quality and publication tests pass; real run includes criterion report, actual DOCX/render hashes and honest limitations. Reopen store and resolve the same immutable final artifact.

**Security / escalation:** Never infer student facts or academic permission from model confidence; escalate requirements whose mandatory human input cannot be supplied.

**Downstream:** M1-06 projects final state; M2 revisions and M6 preflight rely on revision/hash identity.

**Done when — M1-05:**

- Test: `tests/unit/rubric-report.test.ts`, minimum named cases `missing-argument-incomplete`, `fake-citation-incomplete`, `corrected-mandatory-items-prepared`, `no-vision-unknown-disclosed`.
- Command: `node --test tests/unit/rubric-report.test.ts` (exit 0 for deterministic cases; live-only cases run through the task's authorized procedure).
- Evidence: standard fields plus criterion PASS/FAIL/UNKNOWN with locations, frozen readiness classes, publication journal/CAS and immutable output hashes.

## M1-06 — Minimal real desktop and independent engine lifecycle

**Objective / prerequisites:** Show actual work and artifact in a usable desktop, with pause/revision; M1-01/05.

**Files:** Create `apps/agent/src/transport/queries.ts` (query/command handlers on M1-01's authenticated pipe server), `apps/desktop/electron/{main.ts,preload.ts,engine-supervisor.ts,engine-client.ts}`, `apps/desktop/src/{App.tsx,Today.tsx,Folio.tsx}`, Playwright config plus the `test:e2e` script, `tests/e2e/first-artifact.test.ts`; extend `tests/integration/engine-ipc.test.ts` with client/attach cases.

**Interfaces:** Authenticated profile-scoped transport queries/commands from CONTRACTS; renderer never receives database/shell/credential handles.

- [ ] Implement the Electron side of CONTRACTS lifecycle: spawn M1-01's engine detached under the bundled Node, or attach when its pipe is already listening. Run the client half of the handshake, then supervise with backoff from main/tray while main is alive. Authenticate before any private query; do not claim Node sets custom pipe DACLs. If main is absent the engine continues without restart supervision, and manual app relaunch reconnects. Renderer stays sandboxed/context-isolated with a narrow preload. Validate Playwright's Electron launch on this machine before relying on `test:e2e`.
- [ ] Render Today task state and Folio requirements, real preview, file location, checks and known gaps. Open only allowlisted user artifact paths in the trusted editor handler. Display imported/synthetic source status. No theatrical metrics or submitted labels.
- [ ] Implement canonical pause/resume/abort fencing. M1 request-revision creates a new order on current requirement revision with notes, parent artifact and sibling candidate; M2 expands reconciliation. Optional inspection never gates preparation. Show DRAFT_INCOMPLETE separately from prepared, plus Model access connection/free-route/billing/data-term status. Basic keyboard focus/navigation works.
- [ ] Test queries against actual persisted fixtures plus the real run's artifact. Exercise unauthorized IPC, arbitrary open-file path, stale command and two-window attachment. Close the window while work runs and reopen it to observe continuing engine state.

**Verification / acceptance:** Electron launches through the created dev/build procedure; UI displays the same artifact/hash/stage as store and shows its genuine render. The separate engine survives window close. Record manual Windows evidence in addition to automated IPC/UI checks.

**Security / escalation:** No generic renderer IPC to run commands or school actions. Escalate if lifecycle/transport would expose private data.

**Downstream:** M4 extends this UI instead of rebuilding a mock dashboard.

**Done when — M1-06:**

- Test: `tests/e2e/first-artifact.test.ts`, minimum named cases `real-persisted-preview`, `review-is-optional`, `model-access-unconnected-visible`, `revision-sibling-order`, `window-close-engine-continues`.
- Test: `tests/integration/engine-ipc.test.ts` (extended), minimum named cases `main-attaches-to-running-engine`, `prebound-pipe-not-trusted`, `renderer-cannot-open-arbitrary-path`.
- Command: `npm run test:e2e -- tests/e2e/first-artifact.test.ts` and `node --test tests/integration/engine-ipc.test.ts` (exit 0 for deterministic cases; live-only cases run through the task's authorized procedure).
- Evidence: standard fields plus actual window/engine PIDs, authenticated IPC rejection cases, artifact identity and new revision order notes.

## M1-07 — Integrated live proof and fault recovery

**Objective / prerequisites:** Prove the entire milestone with real inference and recoverable state; M1-01–06. The live run may use any enabled provider (DECISIONS section 7). The OpenCode-specific steps below apply only when OpenCode is used.

**Files:** Create `tests/integration/restart.test.ts`, proposed authorized `tools/smoke/free-artifact.ts`, sanitized evidence summary under `docs/implementation/evidence/`; update existing BUILD_STATUS only with observed results.

**Interfaces:** Use the same production eligibility/packet/runner/store paths as the app; smoke tooling cannot bypass gates.

- [ ] Run deterministic checks and build first. In an authorized profile, import the synthetic packet once, execute a real eligible provider, produce/render/check/publish the substantive DOCX and display it. Record route evidence and actual execution IDs/output; a mocked model cannot satisfy this step.
- [ ] Kill native worker and its owned private server during generation; confirm no orphan and no change to shared service state. Restart from CandidateContent progress/content/packet in fresh session, CAS-reject old callbacks and duplicate section/publication. Kill engine around staging/SQL commit; reconcile journal.
- [ ] Inject model-not-found/rate-limit after a checkpoint. Refresh eligibility and switch to another verified free model if available; otherwise demonstrate WAITING_MODEL with intact work. Mark injected errors as injected, not actual provider disappearance.
- [ ] Remove all eligible routes in a controlled configuration. Assert no Codex/paid inference starts, no school mutation capability exists and artifact remains readable. Re-enable an eligible route and resume the actual next safe step.
- [ ] Close/reopen window and kill/relaunch engine/main. OS-restart M1 test uses manual relaunch; autostart is not implemented until M4. Verify hashes/revision/next action, owned-child cleanup and route revalidation. Test controlled disk-full/access-denied without losing prior output. Record no claim of running while machine/main/engine were absent.

**Verification / acceptance:** All first-slice proofs exist: genuine run with an enabled provider and no unapproved cost, editable artifact, substantive rubric/render evidence, useful desktop, restart, no unconfigured writes/paid routes. Deterministic crash tests and real run evidence are separately labeled. If live inference cannot pass eligibility, M1 remains incomplete even if scaffolding passes.

**Escalation:** Missing eligible route is a recoverable external blocker; unsafe cost/isolation shortcuts are forbidden. Preserve local implementation and continue unrelated work using BLOCKER_PROTOCOL.

**Downstream:** M2 begins from a verified usable artifact/store/runner, not an unproven interface collection.

**Done when — M1-07:**

- Test: `tests/integration/restart.test.ts`, minimum named cases `crash-before-db-commit-reconciles`, `late-old-attempt-rejected`, `no-free-model-waits`, `manual-os-relaunch-resumes`.
- Command: `node --test tests/integration/restart.test.ts` (exit 0 for deterministic cases; live-only cases run through the task's authorized procedure).
- Evidence: standard fields plus actual authorized free-model run with every-message audit, DOCX/checks, restart sequence, no orphan/shared-service change and live/mock labels.


## Integration checkpoint, evidence and handoff

Run the created typecheck/unit/integration/build scripts, then Windows desktop and authorized live smoke procedures. TDD focus: OC-01–09, COST-01/02, FILE-01, QUALITY-01/02, MEMORY-01/02, WINDOW-01/02, SUBMIT-01, SECURITY-01, UI-01/02. Record the bootstrap failure separately until fixed.

Exit only with M1-07 evidence and no unresolved first-slice safety/quality failure. Handoff records selected package/runtime versions, exact scripts, isolated configuration method and full route evidence, sanitized packet identity, private artifact/checkpoint paths, process lifecycle, remaining integration gaps and next task M2-01. Do not claim source/browser/submission integration from this sanitized local proof.
