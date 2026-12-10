# Build history (archive)

> Chronological log, October to November 2026, moved here unchanged on 2026-12-10. Early entries are
> superseded by later ones. For the current state, read [BUILD_STATUS.md](BUILD_STATUS.md).

**Status:** M1-01 complete: reviewed runnable headless storage/IPC foundation.
Last verified incremental implementation: `7c00574de273a264977bb032ef32b7463540df43`
(M1-02 corrections/M1-03 pure core, not task acceptance). M1-01 readability checkpoint:
`2f281e17f7c7ceab62d266fd6db319fe35ed62fa`.
Owner-requested Store/transport readability follow-up complete, separately committed:
same 40 targeted / 52 integration / 2 unit; typecheck/build/spec-freeze/diff checks
exit 0. Tests and behavior contracts unchanged; exact staging file list preserved.
Focused Opus review and follow-up READY; [evidence](implementation/evidence/M1-01-storage-2026-10-29.md).
M1-02 is in progress: R4, DPAPI, isolated metadata and deterministic route gates
have targeted evidence in its [task note](implementation/tasks/M1-02.md).
Live disabled-model selection does not enforce catalog closure on v2.1.4:
[blocker](implementation/blockers/M1-02-disabled-model-selection.md). Live execution
on exposed/unknown billing remains blocked; safe deterministic work continues.
M1-03 sourced synthetic fixture is integrated; CandidateContent has 16 targeted
cases and the scoped text packet broker has 13. Native worker boundaries remain
unfinished; packet handling is deterministic proof, not actual worker output.
M1-02 foundation Opus review requires seven corrections; lead fixes pass full
application verification: **88 unit / 69 integration**, typecheck/build/freeze/diff
checks exit 0. Independent targeted re-review is pending. No live inference is
enabled. Earlier correction review timed out; the latest transport review completed
with REVISION_REQUIRED. [Findings](implementation/reviews/M1-02-556bde2-opus.md)
are recorded; no transport/task acceptance. Owner resumed the goal on 2026-10-31.
Lead transport fixes now have real dual-stack/proxy regressions and native stop/
source-drift checks; remaining review findings and worker boundaries stay open.
[Candidate core evidence](implementation/evidence/M1-03-candidate-2026-10-29.md).
The owner goal is to finish M1-01 through M1-03. Owner requested graceful stop;
checkpoint preserved for goal pause. Explicit resume is owner-pending. M1 is incomplete.
Owned authenticated ephemeral native-server metadata and initial SSE framing now
have actual no-inference proof; full permissions/audit/worker execution remain
unfinished. [Runtime evidence](implementation/evidence/M1-02-runtime-2026-10-29.md).
Native metadata-only sessions now show workspace read allowed and private read,
shell, web, MCP and a synthetic session ask override denied. Interrupt requests
complete. Pending-ask rejection and hard-tool confinement remain unverified;
these permission decisions do not mint live eligibility or execution fences.
T7 fragmentation correction: a real child decoding a 4 MiB frame in 16-byte
fragments exceeded the unchanged 10-second budget before the fix and passed in
about 0.2 seconds afterward. T5 now has persistent process/pipe error listeners,
a bounded first greeting, rejection of later stdout and a private stderr budget;
four real-child IO tests and the pinned native probe pass. Independent acceptance
and other native-worker gates remain open.
Pinned loader-source investigation identified separate compatibility-skill roots.
Private launches now explicitly disable ancestor/Claude discovery and refuse
private HOME compatibility roots before launch. Tests reproduced absent flags
and missing refusal, then passed. Native metadata/permission/SSE probe passes;
actual skill-discovery/cache reconciliation remains incomplete. See runtime evidence.
**No autonomous academic workflow implemented yet.**

| Capability | Actual verified state | Next proof |
|---|---|---|
| Electron desktop UI | Not implemented | Launch window with actual Today/Folio data |
| Persistent local background agent | Headless storage/IPC and synthetic process restart verified; desktop supervision pending | Job survives window closure and resumes on restart |
| Browser-chat workforce | Not implemented | Confirm supported Chrome/Brave/native browser harness, real permissioned document attachment and verified artifact/result return |
| Standing document handoff | Specified, not implemented | Give relevant rubrics/PDFs/prior files to eligible workers with no unnecessary approval loops |
| OpenCode free-model discovery | Not implemented | Fetch live configured model list; verify all effective routes are free |
| Autonomous assignment execution | Not implemented | Without per-task prompt or mandatory review, proactively discover/plan/create/check/save real work using an eligible execution route; independent OpenCode free-only proof |
| Classroom source access | Not verified on user's device | Authorized read-only Classwork + Stream + PDF source or explicit access blocker |
| Project memory and revision | Scoped storage, immutable requirements and synthetic checkpoint reopen verified; coursework integration pending | Resume actual academic work from persisted context |
| Real quality verification | Not implemented | Format/render + task-specific rubric and source checks |
| Independent submission modes | Specified, not implemented | LOCAL_ONLY default auto-submit OFF; REVIEW_THEN_SUBMIT holds only school write; AUTO_SUBMIT for scoped preauthorized eligible destination and native receipt; no blind retry |
| Cost and external-action boundaries | Specified, not tested | No unapproved paid route, no unconfigured school write, no data leakage |

**Current implementation issue:** [#1 — First real OpenCode-free-only academic workflow](https://github.com/Hendrizzzz/academic-agent/issues/1). No code is claimed implemented by opening this issue.

**Developer workflow:** The repository now includes a **discoverable native** [`academic-agent-development` skill](../.agents/skills/academic-agent-development/SKILL.md), with mandatory entry instructions in [AGENTS.md](../AGENTS.md) and [Superpowers installation/verification](DEVELOPMENT_WORKFLOW.md). The external vendor plugin is **not verified installed or activated on the student's machine**. General and course-specific **product academic skills** remain planned, **not implemented**. No application runtime has been created by this documentation change.


## Current implementation objective

Deliver **one actual assignment-to-verified-local-file flow** with OpenCode free-only mode, durable saved work and student review. Then prove supported ChatGPT web-chat delegation with authorized documents and configured school submission against a permitted test destination; don't claim a real school integration until tested. Do not stop at a pretty UI mockup or a synthetic-model demo.

## Updating this file

Change a status only when supported by a runnable command, artifact, test, or observed authorized integration. Record command/path, known limitations and next useful step. Be brief. This is a continuity note, not a bureaucratic progress system.

**Research source:** [Private academic-agent-research](https://github.com/Hendrizzzz/academic-agent-research) (historical evidence; not the active build).

## Implementation planning package — 2026-10-28

These P1 creation notes are historical. P1 later received REVISION REQUIRED; current P2 review state is recorded below.

- Added [implementation plan P1](implementation/MASTER_PLAN.md), six executable milestone plans, shared contracts, baseline/requirement mapping, blocker/resume protocol and independent-review/implementer prompts. **DRAFT — AWAITING INDEPENDENT REVIEW** by Claude Code Opus 5.5; no approval received and no application features implemented by this planning work.
- Inspected base `e38c603`, Issue #1 and the approved specifications. Node v24.19.0 and OpenCode v2.1.4 are installed; CLI help was inspected, but no model inference, browser worker, Classroom connection, renderer or submission was exercised.
- Ran `node tools/development/bootstrap-superpowers.mjs install` and `check`: 15 developer skill links are readable. Read pinned upstream entry/planning skills through the file fallback; native harness activation remains unverified.
- Ran `node --test tests/superpowers-bootstrap.test.mjs`: **3 passed, 1 failed**. The missing/wrong-link fixture fails at line 38 with Windows `EPERM` creating a symlink. This does not establish application test coverage. See [baseline evidence](implementation/BASELINE.md) for commands, limits and the owning implementation task.
- Next action: independently review the exact draft planning commit using [REVIEW_PACKET.md](implementation/REVIEW_PACKET.md). After actual approval, the separate implementer starts M1-01 and completes the real free-only artifact/desktop/recovery proof through M1-07.

## Targeted plan revision P2 — 2026-10-28

- Received actual Claude Code Opus 5.5 review of `66d321c`: **REVISION REQUIRED**. Preserved original review commit `d0a849a` and [report](implementation/reviews/66d321c-opus.md); [dispositions](implementation/reviews/66d321c-dispositions.md) cover F-01–24 and optional notes. **P2 is DRAFT — AWAITING INDEPENDENT RE-REVIEW, not approved.** No application implementation started.
- Revised private OpenCode service/config/auth isolation, all-tier/every-route cost proof, provider onboarding/data handling, CandidateContent/schema/readiness, bundled runtime/DPAPI/IPC, M1 fencing and state/control contracts. Added independent early M0 tracks and measurable per-task Done when; corrected source/browser/format/submission dependencies and boundaries.
- Rechecked v2.1.4 standalone metadata without inference: private config sources, zero connected providers, tiered catalog and positive-cost implicit default. Schemas do not prove hidden pinning/permission/event semantics. Shared service stayed stopped before/after. LibreOffice executable exists; no render/live model/school call was performed. See [BASELINE](implementation/BASELINE.md) for attribution/remaining gates.
- Owner answered F-14: unknown retention/training blocks real coursework until verified. F-13 browser scope decision is pending; target retained with independent OpenCode. Developer fixture/launcher code fixes remain separate tooling work; no green suite claim. Only documentation code-span/table formatting and launcher caveat changed outside plans.
- Next: use updated REVIEW_PACKET against the exact pushed P2 commit. Implementation and new account/school authority remain gated separately.

## Final planning revision P3 — 2026-10-28

**Status:** P3 FINAL (content commit `da0370bb0682b9e8661f0398e543f5f9560b7dc3`); recommended for owner release; **not released**. No application implementation has started.

**Who did what.**
- The P1 reviewer (Claude Code Opus 5.5) reconciled P2 and then corrected the remaining defects directly as final plan editor.
- The reconciliation of P2 is independent. The P3 edits are reviewer-authored and **self-checked only**.
- Everything is recorded in the [final reconciliation](implementation/reviews/1abc99e-final-reconciliation.md).

**Corrections made in P3:**
- Split the duplicated M1 runtime ownership: M1-01 engine IPC/CAS, M1-02 DPAPI helper, M1-06 Electron attach.
- Decided the test runner: `node --test` for engine/contracts, Playwright Electron E2E for the desktop. Updated all 27 Done-when commands.
- Added catalog closure and the first-observation rule for hidden model routes.
- Added a complete OpenCode v2.1.4 config-surface table, including `warming`, `share` and `update`.
- Added canonical state enums and the missing UNCERTAIN→ELIGIBLE transition.
- Made the DPAPI helper concrete.
- Normalized the Done-when blocks, with conventions defined once in MASTER_PLAN.
- Rewrote the release record, handoff and review packet.

**Checks run (no inference, no account or school access; OpenCode shared service stayed stopped):**
- `node --test` runs TypeScript against `node:sqlite` (WAL + CAS) on Node v24.19.0.
- A second named-pipe `listen` fails with EADDRINUSE.
- The DPAPI round-trip works through inbox PowerShell 5.1.
- The v2.1.4 config/agent/model schema keys were read from an isolated zero-provider server.
- The package consistency checker passed with 0 problems: 31 tasks, 41 prerequisite edges, no cycles, 43 links, 57/57 TDD IDs, 27 Done-when blocks. Named test cases went from 104 to 120 with none lost.

**Remaining, outside the plan itself:**
- Owner release of the exact commit.
- The F-13 browser scope decision (affects the full-release claim only).
- External prerequisites: runtime provider account and data terms; Google OAuth; Classroom test course; Windows Sandbox.
- The developer fixture EPERM (tooling, still 3/4; not reported green).

**P3.1 (same day, handoff only):** added development orchestration (one lead, worktree-isolated helpers, risk-based assignment), OpenCode development cost safety (`--standalone`, explicit free `--model`; the named `deepseek-v4.1-flash-1017` route is paid), a session stop/handoff protocol and a Resume Prompt to IMPLEMENTER_HANDOFF. No plan content or code changed; still not released.

## Implementation entry / partial M1-01 — 2026-10-29

Owner released `99b47e95621f98d9e3ce52b066585701441babd7`; implementation branch
created from that SHA. The first commit records only that release; the second
records the task note before code. The Git identity interruption is resolved.

Initial erasable TypeScript/Node test scaffolding and SQLite storage are present.
Six synthetic storage tests pass (WAL/reopen, enqueue deduplication, stale fences,
rollback/profile mismatch, interrupted journal quarantine and prior-file retention).
Unit suite, integration suite, typecheck and diff whitespace check exit 0.
See [partial evidence](implementation/evidence/M1-01-storage-2026-10-29.md).

**M1-01 remains in progress:** IPC/ACLs, headless launch, fuller schema/recovery
and independent cross-family review are outstanding. No desktop, live model,
bundled production engine, school connectivity or M1 completion is claimed.
The free smoke entry is explicitly LIVE_BLOCKED. Developer skills were read via
file fallback; link checks pass but native plugin activation is unverified.

## Expanded M1-01 storage/IPC checkpoint — 2026-10-29

Schema v2 migration/records and revision-wide active-attempt guards are implemented.
The headless Windows engine verifies private profile ACLs, acquires a named-pipe
singleton before token/DB access, performs mutual HMAC authentication and reopens
synthetic checkpointed work with old attempts fenced. Recovery quarantines orphan
bytes and detects missing/corrupt files while retaining history/prior versions.

Verified on host Node 24.19.0: targeted storage/IPC tests **23 passed**, integration
suite **24 passed**, unit **1 passed**, typecheck exit 0. See
[evidence and limits](implementation/evidence/M1-01-ipc-2026-10-29.md).

**M1-01 remains in progress.** `build` still only typechecks; runnable distribution
staging and independent cross-family review remain. Production Node bundling/
upstream provenance/license verification is unfinished (required before M4).
No desktop, live model, actual academic deliverable, school access/write or M1
completion is claimed. Native Superpowers activation remains unverified; file
fallback and 15 readable link checks only. No owner decision blocks local work.

## Developer Superpowers repository integration — 2026-10-27

- Pinned the **official** `obra/superpowers` v7.0.1 commit `2ce8aa15d05bd57213e6f746f953aafb7ded7a8b` as a developer-only Git submodule at `tools/development/obra-superpowers`; no upstream code was copied into student runtime.
- Added native skill-link activation/check command: `node tools/development/bootstrap-superpowers.mjs install` then `node tools/development/bootstrap-superpowers.mjs check`. Added an isolated OpenCode developer launcher: `node tools/development/bootstrap-superpowers.mjs opencode`.
- Added four fixture-based bootstrap tests in `tests/superpowers-bootstrap.test.mjs` (link/idempotency, conflict safety, link verification, OpenCode config). Run: `node --test tests/superpowers-bootstrap.test.mjs`.
- Verification limit: bootstrap logic was tested with local fixtures; **Windows plugin activation and real Codex/OpenCode skill invocation were not performed** here. The application itself is still not implemented.

## M1-01 staging continuation — 2026-10-29

`build` now typechecks and creates `dist/engine`, an allowlisted development
layout with copied pinned Node 24.19.0, engine/contracts source, SQL migrations,
launcher and manifest. The staged executable passes authenticated headless
launch/persist/forced-termination/reopen tests outside the checkout working directory.
An absolute handshake deadline rejects slow preauth traffic. Verified: targeted
storage/IPC 24, integration 26, unit 1; build/typecheck exit 0. These are local
synthetic tests; M1-01 still requires full-range cross-family review/dispositions.
Production Node provenance/licenses remain an M4 gate. No product inference,
provider onboarding, school access or school write occurred.

## M1-01 independent review and safety fixes — 2026-10-29

Anthropic Claude Opus 5.5 independently reviewed the full `9137c58..ad3897e`
implementation range. [Report and dispositions](implementation/reviews/M1-01-ad3897e-opus.md).
The lead reproduced and fixed its blocking ACL-mutation and expired-singleton
findings. Existing recognized profiles now receive read-only privacy checks;
only empty roots are hardened. Credential retirement fences active work, closes
storage and releases the pipe for relaunch. Streaming ACL traversal reopens a
profile beyond 10,000 entries without rewriting root permissions, with a bounded
60-second fail-closed watchdog. Legacy private profiles remain compatible.

Final local synthetic verification: targeted storage/IPC **25 passed**,
integration **34 passed**, unit **1 passed**, typecheck and build exit 0. Staging
uses the copied host Node; production provenance/licenses remain unverified.
Verified implementation checkpoint: `308cff504d0278733c41874be34d6d8d2f522e44`.
**M1-01 remains incomplete:** fix follow-up review, nonce retirement saturation,
remaining audit/WAL/transaction/quarantine findings and final acceptance are open.
No M1-02 work, product inference, school access or writes; no owner decision pending.

## M1-01 follow-up implementation — 2026-10-29

Schema v3 preserves existing audit history and supports audited work-level takeover
without fictional attempts. Repeated takeover preserves resume state; restart fences
inconsistent claims without resuming paused/cancelled work. Startup verifies WAL;
rollback failure preserves the primary error and closes storage. Retention plans
preserve quarantine associations across bookkeeping failures, index orphan/legacy
bytes and never delete retained drafts. Bounded rename retry preserves prior files.
Stale temporary endpoint credentials are cleaned after singleton/privacy checks;
privacy failures expose only allowlisted reasons.

Verified on host Node 24.19.0: targeted storage/IPC **38 passed**, integration
**50 passed**, unit **1 passed**, typecheck/build/diff check exit 0. Nonce retirement
uses the actual 16,384 limit; proof-state and frame-cap tests pass. Staging's nested
runner passes 12 IPC cases (10 staged process cases, 2 checkout-source pipe cases).
[Storage evidence](implementation/evidence/M1-01-storage-2026-10-29.md),
[IPC evidence](implementation/evidence/M1-01-ipc-2026-10-29.md).

**M1-01 remains incomplete** pending different-family follow-up review and final
acceptance/dispositions. Production provenance/licenses and hardware power-loss
proof remain unverified. No M1-02, inference or school access/write; no owner item.

Verified implementation checkpoint: `bd512c9151183abcecc79d0a0baa84c65e050809`.
Separate developer tooling check `node --test tests/superpowers-bootstrap.test.mjs`
remains **3 passed / 1 failed**: `missing and wrong links fail verification`, EPERM
creating a Windows `dir` symlink during fixture setup. This pre-existing defect
is not an application-suite pass and does not establish native plugin activation.

## M1-01 final code checkpoint — 2026-10-29

Verified implementation: **`b187cda858bcddbd9aa42cf6c2248dd31a965ab7`**.
Opus follow-up accepted prior safety/storage fixes and task-boundary deferrals,
then required Unicode profile support, failed-storage engine shutdown and exact
evidence binding. Both defects were reproduced and fixed; the canonical task note
now names the exact SHA and evidence contains fresh redacted schema-v3/WAL output.
Checks rerun at that SHA: **40 targeted, 52 integration, 1 unit passed**;
typecheck/build/range diff check exit 0. Nested staged IPC runner passes 14 cases.

**M1-01 remains incomplete pending the final targeted R1/R2/R3 review.**
Nonblocking review items R4–R10 have explicit M1-02/M1-03/M2/M4 owners in the
existing review table. Separate developer fixture remains 3 pass / 1 EPERM fail.
No M1-02, product inference, provider onboarding, school access/write or owner item.

## M1-01 accepted — 2026-10-29

**M1-01 is complete; M1 as a whole remains incomplete.** Opus final targeted
review returned M1-01 READY for code `b187cda858bcddbd9aa42cf6c2248dd31a965ab7`
with evidence at `5dd6a2206581ab3e56dd4049cff13a1769102cbd`. The required
documentation-only delta check passed. [Review/dispositions](implementation/reviews/M1-01-ad3897e-opus.md).

Preserved and merged owner governance commit `91432e9a344a806ddc61b4d236e579796756e9c7`
without editing frozen specifications. Integrated checkpoint:
**`ca37d307b6d3604193114f002bd1cf57c84152a6`**. Application code/tests remain the
reviewed code; owner governance adds the second unit test. Final verification:
**40 targeted / 52 integration / 2 unit passed**, typecheck/build/range diff check
exit 0; specification freeze confirms all five files match. An initial merged run
hit the test helper's ~10-second startup guard (39/40); one exact rerun passed.
Evidence retains this host-load flake; no timeout or assertion was weakened.

Separate developer bootstrap suite remains **3 pass / 1 existing EPERM fail**.
No blanket all-repository-tests-green or native Superpowers activation claim.
Next task is M1-02: address R4 before adding its runtime tree, then private runtime,
catalog-closure/cost gates and DPAPI. R4–R10 remain owned later-task follow-ups.
No owner decision or M1-01 blocker remains; no product inference or school action.

## M1-02 isolated provider onboarding mechanism — 2026-11-01 (mock/local; LIVE_BLOCKED)

Adds `apps/agent/src/workers/opencode/onboarding.ts`: explicit single-use, opaque
owner authorization (provider, account label, terms URL, dated billing declaration),
DPAPI-sealed credential under `<profile>/secrets/` (outside `opencode-runtime/`),
non-secret reference record, and a single-use injection handle consumed only by
`startPrivateServer` (`OPENCODE_API_KEY`, verified in pinned upstream
`packages/ai/src/providers/opencode.ts:20`). A pre-existing `auth.json` in the runtime
data tree now refuses startup (`UNVERIFIED_RUNTIME_AUTH`). Verified with synthetic
sentinels only: 6 new integration cases (`tests/integration/provider-onboarding.test.ts`);
full suites **88 unit / 75 integration**, typecheck, spec-freeze (5 files), diff check pass.
Not verified: any live provider connection, account billing state, free-model access
under a key, catalog closure (still false), other-user DPAPI. No sign-in, payment,
inference or school access occurred. Owner account step requested; see task note.

## M1-03 deterministic boundary slice — 2026-11-01 (mock/local; LIVE_BLOCKED)

Adds ConfinedAskResponder (reject-all with deadline), engine-mediated candidate IO with
ordered atomic checkpoints/resume, packet-derived CandidateContext, and registered-PID
owned-tree termination used by the private-server stop. `tests/integration/worker-boundary.test.ts`:
8 cases; full suites **88 unit / 83 integration**, typecheck, spec-freeze (5 files), diff check pass;
no-inference native probe (`probe-server.mjs`) exits 0. Permission-denial cases are a model of
pinned source semantics plus earlier native decision observations, not tool-execution proof.
Not implemented: durable runner/CAS wiring, live worker. No inference, sign-in or school access.

## M1-03 durable runner (fake worker port) — 2026-11-01 (mock/local; LIVE_BLOCKED)

`apps/agent/src/workers/opencode/runner.ts`: engine-driven section loop with route/packet
gates before any claim, M1-01 attempt CAS on every durable write, restart resume, stale-output
discard and per-section deadline. `tests/integration/runner.test.ts` 8 cases against a fake
worker and the synthetic public packet; **88 unit / 91 integration**, typecheck, build,
spec-freeze pass. No real model worker, prompt operation, inference or school access exists yet.

## M1-04 DOCX generation and render validation — 2026-11-01 (real local tools; no model)

`apps/agent/src/artifacts/{docx,render,validate}.ts` with pinned `docx@9.15.1` and
`pdfjs-dist@6.4.299`. Verified on this machine with the real LibreOffice 26.2.2.2
(`C:\Program Files\LibreOffice`): CandidateContent v1 maps to an editable DOCX (malformed
Markdown, unknown citations rejected), a headless render with a unique per-run profile
produces the PDF, and deterministic checks cover required sections, every table cell and
row, citations, blank pages and text outside the page. `tests/integration/docx-roundtrip.test.ts`
8 cases pass; full suites **88 unit / 99 integration**, typecheck, build pass. Visual review is
reported as UNKNOWN (no vision route ran); manual page-image inspection has not been done by
this change. Not verified: a real split-row negative, registry-based renderer discovery,
shared-profile contention, a locked/read-only output. Render tests need LibreOffice and skip with an
explicit RENDERER_UNAVAILABLE reason if it is absent. No inference, sign-in or school access.

## M1-05 verification and atomic publication — 2026-11-01 (mock reviewer input; real local render; no model)

`verifyArtifact` (Readiness Policy v1 with located evidence and frozen criteria) and a journaled, attempt/revision/ownership-CAS
`publishCandidate` with immutable reports (migration 004). `tests/unit/rubric-report.test.ts` 6 and
`tests/integration/publication.test.ts` 7 cases pass; full suites **94 unit / 106 integration**, typecheck and build pass.
Rubric review findings are supplied test data, not a model reviewer; visual confidence is UNKNOWN. A one-off 180 s stall of a LibreOffice
case was seen once when several test files rendered concurrently (not reproduced in two later full runs); no machine-wide render lock exists.
No inference, sign-in or school access.

## M1-07 deterministic restart cases and pipeline — 2026-11-01 (mock worker/reviewer, real render; LIVE_BLOCKED)

`prepareArtifact` wires gates -> runner -> VERIFYING -> DOCX -> LibreOffice render -> checks -> verify -> journaled publish.
`tests/integration/restart.test.ts` 5 cases pass (crash before DB commit, late old attempt, no free model waits then resumes,
manual relaunch resumes, renderer unavailable => unknown draft). Also: fenced `park` to WAITING_MODEL (fixes a stuck claimed attempt
when the route lapses), machine-wide render slots. Full suites **94 unit / 112 integration**, typecheck, build pass. The model and reviewer are
mocks; no live inference, account, sign-in or school access. M1 is NOT complete until a real free-model run passes eligibility.

## M1-06 engine side (queries, controls, desktop client) — 2026-11-01 (real local persisted artifact; no model; desktop UI not built)

Identifier-only engine queries and version-guarded commands, page-image previews bound to the artifact hash, revision requests
(migration 005), and the desktop client half of the authenticated handshake. Verified with a real persisted artifact (mock worker text, real
LibreOffice render) through the real engine process: **94 unit / 121 integration** pass, typecheck and build pass. The Electron shell, React UI and
Playwright e2e do **not** exist yet; nothing in the desktop is claimed as running. No inference, sign-in or school access.

## M1-06 desktop shell, UI and e2e — 2026-11-01 (real local persisted artifact; no model)

Electron 45.1.0 app (main/preload/narrow IPC, React Today/Folio) attaches to the independent detached engine and shows a real persisted
artifact: version/hash, both genuine rendered pages, checks and disclosed gaps, optional review, revision requests, model access
UNCONNECTED. `npm run test:e2e -- tests/e2e/first-artifact.test.ts` 6 pass; full suites **94 unit / 122 integration**, typecheck, build pass.
The artifact content comes from a mock worker over a synthetic fixture; no live model, account, sign-in or school access. No restart-supervision
loop or Needs-you/Upcoming views yet.

## M1-07 additions: verification-error release and injected publication faults — 2026-11-01 (mock worker; real render)

An unexpected error after VERIFYING began now releases the attempt to RETRYING under its fence (no stuck claim; a retry regenerates no section),
and injected ENOSPC/EACCES during publication keep the prior immutable version with the attempt still valid. Full suites **94 unit / 124 integration**
pass, typecheck and build pass. Injected faults are labelled injected, not real disk exhaustion. Different-family review prompt for M1-04 to M1-07 is
`docs/implementation/reviews/M1-04-07-codex-review-prompt.md`. M1 remains incomplete until a real free-model run passes eligibility.

## M1-06 supervision case — 2026-11-01

`engine-crash-is-supervised-and-recovers` (e2e): a hard-killed engine is restarted/re-attached by the running app and the window shows the same persisted
artifact. 7 e2e cases pass. No tray; real run artifact still pending the account.

## M1-03 gated prompt path and section worker adapter — 2026-11-01 (MOCK transport; LIVE_BLOCKED)

Adds the only inference-capable code path (`inference.ts`, `server.ts: promptOnRoute`, loopback allowlists) and the SectionWorker adapter. Protocol shapes were read from the pinned
OpenAPI via the metadata path; tests use a mock transport/prompt (8 cases) and one runner+validator case. Full suites **94 unit / 132 integration** pass, typecheck passes.
Never run against a real server or model; no inference, sign-in or school access occurred. `tools/runtime/smoke-free.mjs` still fails closed.

## M1-02 live fact producer — 2026-11-01 (real metadata observation, no inference; LIVE_BLOCKED on the account)

Owner decision recorded (declarations + per-message tripwires, attestation max 24 h, closure false). `live-evidence.ts` + reader implemented; 4 unit cases and
`tools/runtime/probe-live-evidence.mjs` against the real pinned v2.1.4 with no credential: config/policy/integration/pinning/audit/tools flags observed true,
account unconnected, closure false. Full suites: see latest run. No prompt, sign-in or payment occurred.

## Live smoke tooling — 2026-11-01 (LIVE_BLOCKED on the owner key; no inference)

Authorized smoke tool, owner connect step, model reviewer (mock-tested), runbook. `--dry-gate` against the real pinned server reaches ELIGIBLE with the LIVE packet
(assumed credential; proves plumbing only) and surfaced/fixed one gate defect. Suites: 98 unit / 135 integration / typecheck pass. No prompt, sign-in or payment occurred.
