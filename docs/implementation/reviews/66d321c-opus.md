# Independent review — Academic Agent implementation plan P1

- **Reviewed commit:** `66d321cfe466890014114e523c677fc13132745a` (branch `codex/implementation-planning`, clean checkout, HEAD verified equal)
- **Reviewer:** Claude Code, model Opus 5.5 (`claude-opus-5-5`), 2026-10-28
- **Verdict:** **REVISION REQUIRED** (= CHANGES REQUIRED). Targeted revision, not a rewrite.
- **Scope of authority:** This review grants no account access, paid inference, credentials or school-mutation authority. No planner document or production code was modified; this file lives on the separate branch `review/66d321c-opus`.

## 0. How this review was conducted

**Development skills.** I read root `AGENTS.md` and `.agents/skills/academic-agent-development/SKILL.md` by direct file read. Claude Code does not discover `.agents/skills`. `node tools/development/bootstrap-superpowers.mjs check` reports 15 valid links. However:
- No Superpowers plugin is installed in `~/.claude/plugins`.
- `using-superpowers` is absent from this harness's skill catalog.

**Superpowers was therefore NOT natively active.** I consulted pinned vendor files (`writing-plans`) by direct read only as a reference standard. This was a manual engineering review.

**Read in full:**
- DECISIONS, PRD, SDD, TDD, IMPLEMENTATION_HANDOFF, BUILD_STATUS, DEVELOPMENT_WORKFLOW, RESEARCH_HANDOFF, RECONNAISSANCE_FINDINGS and REPOSITORY_POLICY.
- README, app READMEs and the tests README.
- Issue #1, including the owner clarification (via `gh`).
- All 13 package documents and all six milestone files.
- `tools/development/*` and `tests/superpowers-bootstrap.test.mjs`.

**Executed (read-only; no model inference, no account mutation):**

| Check | Observed |
|---|---|
| `node --test tests/superpowers-bootstrap.test.mjs` | 3 pass / 1 fail. EPERM at line 38, reproducing BASELINE |
| `opencode --version`, help for all subcommands | v2.1.4. `run`/`models`/`api` accept `--standalone` / `--server`, and by default connect to a **shared background service** |
| `opencode service status` → `debug config` → `service status` | Service was `stopped`. `debug config` **silently auto-started** the shared service (later found on port 28894). I stopped it again; final state `stopped` |
| `debug config` with `XDG_CONFIG_HOME` / `OPENCODE_CONFIG` / `OPENCODE_CONFIG_DIR` → empty dir, while shared service ran | **No effect.** The global config (including a third-party `context-mode` MCP server from an unrelated project) was still reported |
| `opencode api --standalone GET /api/config`, baseline vs `XDG_CONFIG_HOME=<empty>` | Baseline: global `opencode.json` with the MCP server. With override: **only the empty dir; global config gone** |
| `opencode api --standalone GET /api/provider` with empty `XDG_DATA_HOME` | **Zero providers.** Credentials live in the data dir |
| `GET /openapi.json` | Structured ops exist: `model.list`, `model.default`, `provider.list`, `agent.list`, `config.get`, `event.subscribe`, `session.permission.reply`, `session.switchModel`, `websearch.providers` |
| `GET /api/model` | 475 models. `cost` is an **array of tiers**, e.g. `[{input:1,output:5,cache:{…}},{tier:{type:"context",size:272000},input:2,…}]`. 35 zero-input entries across `opencode`, `opencode-go`, `openrouter …:free` |
| `GET /api/model/default` | **`openrouter` / `openai/gpt-6.1-terra-pro`, a paid model**, is this machine's implicit default |
| `node -e "require('node:sqlite')…"` | Works on Node 24.19.0, SQLite 3.53.3, WAL OK. No native module needed |
| `codex exec --help` | `--model --sandbox --json --output-schema --ephemeral --profile -C` available |
| Renderer probe | LibreOffice installed at `C:\Program Files\LibreOffice\program\soffice.exe` but **not on PATH**. MS Office present |
| Traceability script | 57/57 TDD IDs mapped, 27 task headings, no orphans. Planner self-check confirmed |
| Term search over package | 0 mentions of: `standalone`, background service, `provider.use`, `XDG`, `OPENCODE_*`, cost tiers, `websearch`, maintenance-agent model pinning, OAuth testing-mode token expiry, `node:sqlite`, Electron runtime for engine, DPAPI/safeStorage |

**Official docs consulted:**
- opencode.ai/v2/docs/{config, models, policies, agents, cli}.
- Classroom REST `studentSubmissions.modifyAttachments` and `courses.announcements`.

**Evidence tags used below:**
- **[L]** verified locally on this machine
- **[D]** verified in official docs
- **[R]** engineering reasoning
- **[A]** unverified assumption or open question

## 1. Overall verdict — REVISION REQUIRED

The package is strong in posture, coverage and honesty:
- fail-closed cost gating;
- live/mock/blocked distinction;
- read/write capability separation;
- immutable revisions and compare-and-swap publication;
- receipt reconciliation;
- complete TDD traceability;
- a usable blocker/resume protocol.

It does not reopen settled product decisions.

**However, its most important first-milestone task (M1-02/M1-03, free-only OpenCode execution) is planned against an incorrect model of the installed OpenCode.**

On this machine, v2.1.4 behaves as follows:
- It routes commands through a shared per-user server that ignores the caller's environment.
- It resolves an implicit **paid** default.
- It exposes cost as context tiers.
- It offers only provider-granular hard policies.

None of these appear in the plan. An implementer following M1-02 as written will most likely either:
- stall in open-ended investigation; or
- produce a false "isolated, all-free" pass, by checking isolation through a command that hits the shared service, or by allowing a provider that also serves paid models.

Two further gaps would leave M1's finish line undefined or invented independently by each session:
- There is no readiness rule for publication.
- There is no content contract between the worker and the DOCX generator.

These are fixable with targeted edits. Only the revised sections need re-review.

## 2. Executive assessment

**Strengths.**
- **Requirement coverage is genuinely complete.** Every PRD P-xx, SDD section, TDD ID and Issue #1 proof has an owner.
- **The right invariants are stated:**
  - unknown cost blocks;
  - workers never hold school authority;
  - approval binds hash + requirement revision + destination + policy revision;
  - VERIFIED only from destination evidence;
  - no blind retry;
  - takeover epoch;
  - UNKNOWN never masquerades as PASS.
- **M1 is correctly a vertical slice** (packet → free run → DOCX → checks → restart → desktop), not scaffolding.
- **Scope discipline.** There is no agent framework, gateway, vector store or skills registry.
- **BLOCKER_PROTOCOL** is proportionate and the prompts are pasteable.

**Principal weaknesses.**
1. M1-02/03 describe *what* must be proven but not *how* on the installed version. Verified facts contradict their implicit assumptions (F-01, F-02, F-04, F-05).
2. Several M1 hand-off contracts are undefined:
   - the readiness/publication rule (F-03);
   - the worker content contract (F-06);
   - the transition table (F-09);
   - the engine runtime topology (F-07).
3. Long-lead external dependencies are sequenced late (F-13):
   - OpenCode Console/provider account;
   - Google Cloud project and OAuth testing-mode behavior;
   - the browser-workforce mechanism;
   - a Classroom test course.
4. Several acceptance criteria are qualitative. Tasks are multi-day bundles, so per-session completion is hard to judge (F-15).
5. Source and submission realities need concrete handling (F-10, F-11, F-12):
   - comments are API-invisible;
   - browser reads carry ambient write authority;
   - model-inferred policy facts must never *enable* AUTO_SUBMIT.

**Readiness:** M1-01 could start now with the F-07/F-08 decisions folded in. M1-02 through M1-07 should wait for the revisions below.

## 3. Findings by severity

Severity key: P0 Critical · P1 Major / blocking · P2 Material (must be fixed before the affected milestone; MAJOR where marked) · P3 Minor / clarification · OPT optional.

### P1 — Major, must fix before M1-02 onward

#### F-01 · P1 · M1-02, M1-03, M1-07, CONTRACTS (WorkerCapability/RouteEvidence), MASTER_PLAN risk table — the OpenCode shared background service defeats config isolation **[L][D]**

**Problem.** In v2.1.4, `run`, `models` and `api` use one shared per-user background server by default. Per the official CLI docs, that server "owns sessions, configuration, integrations, permissions, and tool execution".

**Local evidence:**
- A read-only `opencode debug config` auto-started it.
- With it running, `XDG_CONFIG_HOME` / `OPENCODE_CONFIG` / `OPENCODE_CONFIG_DIR` on the caller had no effect.
- The user's global config, including a third-party `context-mode` MCP server from an unrelated project, remained active.
- Under `--standalone`, `XDG_CONFIG_HOME` did remove the global config source.
- Sessions, auth and the OpenCode DB live under the data dir and are shared with developer sessions unless that dir is also isolated.

M1-02 step 3 says "verify whether isolation environment variables actually suppress inherited configuration" without knowing any of this.

**Consequence.** Student workers would inherit:
- developer plugins (the Superpowers isolation requirement in AGENTS.md is violated);
- unrelated MCP tools and egress;
- the shared session DB, where coursework would be stored beside developer sessions;
- the global default model.

The isolation check itself may be run against the wrong server, producing a false pass.

**Correction.** Replace M1-02 step 3 with:

> Runtime OpenCode never uses the shared service. Every engine invocation passes `--standalone`, or targets an app-owned server started with `opencode serve` (prefer `--stdio`; else loopback on an ephemeral port), launched with:
> - `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_STATE_HOME`, `XDG_CACHE_HOME` and `OPENCODE_DB` all inside `<profile>/opencode-runtime/`;
> - a generated config containing only app settings.
>
> Before every route check, `GET /api/config` on that server must list only the app config sources. Detect system config (`%ProgramData%\opencode`) and Console-workspace policies, which XDG cannot isolate; if present, record them and block unless they are compatible.
>
> Test: put a sentinel MCP server and plugin in the real global config. Assert that neither appears in the runtime config, catalog or tool list.
>
> The engine must never invoke a bare `opencode <cmd>`. Add a code-level wrapper that refuses to spawn without `--standalone`/`--server`. The bound OpenCode version is part of route evidence; detect `opencode upgrade`/auto-update and re-check.

Record this verified behavior in BASELINE.

**Downstream.** M1-07, M2-02 (subagents), M5-03, M6-04 (installed lifecycle). Also developer tooling: `bootstrap-superpowers.mjs opencode` sets `OPENCODE_CONFIG` on a client that may attach to the shared service [A]. Track it separately in DEVELOPMENT_WORKFLOW; out of plan scope.

**Verification.** Sentinel test above. Runtime `GET /api/config` evidence in M1 evidence file. Shared service state is unchanged by any engine operation.

#### F-02 · P1 · M1-02 (eligibility.ts), CONTRACTS (`checkRoute`, RouteEvidence), TDD OC-02/OC-08/COST-01 mapping — the free-route gate uses insufficient primitives **[L][D]**

**Problem.** Four verified facts break a gate that checks "the selected model is free":

1. **The implicit default is paid on this machine** (`openrouter/openai/gpt-6.1-terra-pro`). Docs: the default falls back to "the newest available supported model". So any agent without a pinned model can resolve to a paid route.
2. **Subagents inherit the session model unless configured, and hidden maintenance agents (`compaction`, `title`, `summary`) exist.** Their model selection is undocumented [D].
3. **`cost` is an array of tiers** (context-size pricing) [L]. A route can be $0 at one tier and paid at another.
4. **Hard `policies` are provider-granular** (`provider.use`), not model-granular [D]. `openrouter` and `opencode` each serve both free and paid models, so "allow the provider of my free model" also allows paid siblings.

There is also a `websearch.providers` route [L], with unknown cost and egress. Policies "do not sandbox plugin code" [D].

**Consequence.** COST-01/OC-08 could be "passed" by pinning only the primary `--model` while hidden routes remain billable — the exact failure DECISIONS §6 forbids.

**Correction.** Specify the gate algorithm in M1-02/CONTRACTS:

- (a) **Catalog.** Read from the isolated runtime server's `GET /api/model` and `GET /api/provider`, not CLI text.
- (b) **FREE definition.** FREE only if **every** cost tier has `input = output = cache.read = cache.write = 0`, with no unrecognized cost fields and `enabled`/`status` usable. Anything else is UNKNOWN_COST.
- (c) **Generated runtime config:**
  - pins `model` at root;
  - pins `model` on **every** agent the runtime can reach, including `build`/`general`/`explore` and the hidden `compaction`/`title`/`summary` (verify these keys are honored in 2.1.4; if a hidden agent cannot be pinned, disable it or block);
  - disables unused agents (`disabled: true`);
  - denies `subagent` launches except pinned agents;
  - adds `policies`: `provider.use` deny `*` then allow only required providers; `integration.use` deny `mcp:*`, `plugin:*`, `skill:*`; `tool.use` deny websearch unless its provider is proven free and egress-eligible.
- (d) **Account billing exposure** in RouteEvidence: record whether the provider account can incur charges (payment method, credit balance, auto-reload). Unknown means exposed. When exposed and the provider also serves paid models, eligibility requires (c) to be fully enforced; otherwise block. Account-level zero exposure is the strongest preventive control. Recommend it in onboarding (F-04).
- (e) **Runtime audit (detective control).** Subscribe to `/api/event`. Assert every assistant message, including child sessions and maintenance messages, used an approved provider/model and reported cost 0. On violation: abort the session, mark the route blocked, raise a NEEDS_YOU diagnostic. Cross-check after each run with `opencode stats --cost --json --standalone` against the runtime data dir.
- (f) **Fixtures:**
  - a paid default;
  - a tier-2 nonzero cost;
  - a mixed free/paid provider;
  - an unpinnable hidden agent;
  - a websearch provider;
  - a config change after check (digest mismatch).

**Downstream.** M1-03 (runner must consume the generated config), M1-07, M2-02, M5-03.

**Verification.** Unit tests for (b)–(f). A live run's evidence shows the effective config digest, every message's model and zero cost.

#### F-03 · P1 · M1-04, M1-05, CONTRACTS (`PublishRequest`, VerificationReport) — no readiness/publication rule **[R]**

**Problem.** The documents contradict each other:
- CONTRACTS: publish "succeeds only if … verification is sufficient".
- M1-05: "a useful incomplete draft can be shown with explicit incomplete status".
- M1-04: "no unresolved *material* layout finding".
- M1-04 also requires visual review "through rendered images or a suitable visual review route", but no free image-capable model is guaranteed.

Nothing defines "sufficient", "material", or when an UNKNOWN blocks PREPARED_PRIVATE.

**Consequence.** M1's exit gate is unmeasurable. Implementers either block forever when no vision model exists, or pass vacuously. Each session will invent a different rule.

**Correction.** Add a **Readiness Policy v1** table to CONTRACTS:

| Check class | Examples | Effect |
|---|---|---|
| Mandatory deterministic | DOCX opens; every page renders; required sections present; word-count band; required table present with all cells in rendered PDF text; every citation resolves to a packet reference; no worker-claimed file missing | Any FAIL → not PREPARED_PRIVATE |
| Mandatory rubric criteria | Each explicit criterion | FAIL blocks. UNKNOWN blocks only if the criterion is mandatory and was checkable |
| Visual quality | Deterministic first (no text outside page box via PDF text positions; no empty pages; table not split mid-row where detectable); vision review only if an eligible free image-capable route exists | Otherwise UNKNOWN, disclosed as a limitation; does not block |
| Advisory | Style, flow | Never blocks |

Define the two publish outcomes `PREPARED_PRIVATE` and `DRAFT_INCOMPLETE`. Both are immutable, visible and versioned; only the former is "ready".

Define the non-progress stop rule: stop when two consecutive revisions do not reduce the set of failing mandatory items. This is a safety bound, not a quality cap. Record a resumable reason.

**Downstream.** M1-06 status labels, M2-02 progress measure, M4-03 formats, M6-01 preflight.

**Verification.** Fixture tests:
- missing argument, fake citation and split table → DRAFT_INCOMPLETE;
- corrected document → PREPARED_PRIVATE;
- no vision route → PREPARED_PRIVATE with a visual-UNKNOWN limitation.

#### F-04 · P1 · M1-02, M1-06 (status surface), Issue #1 goal 1 — runtime provider authentication and onboarding are missing **[L][D]**

**Problem.** Isolating `XDG_DATA_HOME` (required by F-01) yields **zero providers** [L]. Per the docs, the `opencode` free provider is absent until a Console account is connected or `OPENCODE_API_KEY` is set; OpenRouter `:free` needs a key. M1-02 mentions only "minimum permitted provider authentication". There is no:
- student-facing step;
- storage decision;
- billing-exposure capture;
- protection of the runtime's own `auth` store from the worker's read tool.

**Consequence.** M1-07's live proof cannot run, or a developer "fixes" it by sharing the global auth/data dir, which re-opens F-01.

**Correction.** Add an M1-02 step and an M1-06 surface:
- a runtime-profile provider connection flow, either `opencode auth login` executed with the runtime env, or a key from the OS credential store injected as an env var into the private server only;
- provider/account identity and billing exposure (F-02 d) recorded;
- a "Model access" status in the desktop: connected / no eligible free model / exposure unknown;
- the runtime data dir placed outside any worker workspace, with `tool.use` deny on reading it.
- Test: the worker attempts to read the runtime auth file → denied.

**Downstream.** M4-04 installed onboarding, M5-04 Codex auth analogous.

#### F-05 · P1 · M1-03 (runner.ts, permissions.ts) — worker invocation interface and confinement are unspecified **[L][D][A]**

**Problem.**
- The `run --format json` event schema is undocumented. So is the behavior of `ask` permissions in non-interactive `run` (hang or deny) [D].
- `--auto` is rightly forbidden.
- "Mediated read-only research" and "appropriate OS boundary" are undefined on Windows.

Yet M1 needs neither shell nor network: the synthetic packet supplies its references, and M1-04 already makes trusted code generate the DOCX.

**Consequence.** The implementer must invent the interface and sandbox. That risks an unconfinable shell, network egress of coursework through fetch URLs, or a hung run waiting on a permission prompt.

**Correction.** In M1-03:

1. **Choose the invocation by explicit criteria.** It must:
   - expose the model of every message, including child sessions;
   - let the app answer or deny permission requests deterministically;
   - support abort;
   - permit whole-tree kill.

   The likely fit is the app-owned private server plus the HTTP API (`session.create`, prompt, `event.subscribe`, `session.permission.reply`, abort). `run --standalone --format json` is acceptable only if it meets all four. [A: verify on 2.1.4.]
2. **Express every restriction as hard `policies`** (binary, never prompt) plus agent `permissions`.

   M1 worker capability set:
   - read/edit/write only under the attempt workspace;
   - deny `shell:*`;
   - deny webfetch/websearch;
   - deny all MCP/plugins/skills;
   - deny reads of the runtime data dir and the profile store.

   Any `ask` that still reaches the runner is answered `deny` and logged.
3. **Windows process tree.** Kill via `taskkill /PID <pid> /T /F` or a Job Object. Assert that no orphaned private `opencode` server remains (it is a separate process).
4. **Defer the OS-level sandbox to M4-03**, where code execution genuinely needs it (see F-16).

**Downstream.** M1-07 kill tests, M2-02 (subagent permissions), M5-03.

### P2 — Material

#### F-06 · P2 (MAJOR for M1) · M1-03 → M1-04, CONTRACTS — no worker→artifact content contract and no resumable progress format **[R]**

**Problem.** M1-04 "maps worker content into a document", but the format is never defined. OC-07 ("resume without duplicated output") needs a defined progress file.

**Correction.** Add `CandidateContent v1` in `packages/contracts`:
- `content.md`: a constrained Markdown subset with H1–H3, paragraphs, lists, pipe tables, and citation markers `[@refId]`.
- `references.json`: IDs must exist in the packet.
- `progress.json`: outline, completed sections, open issues, last stage.

Requirements:
- A JSON schema; the generator rejects unknown constructs.
- The worker is instructed to update `progress.json` after each section.
- Resume means a fresh session given packet + `progress.json` + current content.
- Tests: duplicated section after resume, unknown reference ID, malformed table.

#### F-07 · P2 (MAJOR for M1-01/M1-06) · M1-01, M1-06, M4-04, CONTRACTS (secrets, IPC) — the engine runtime and process topology are undecided and partly infeasible as written **[L][R][A]**

**Problems.**
- **No Node in the packaged app.** M1-01 says the engine runs "under its own Node runtime", but students have no system Node. The packaged engine must be either Electron's binary with `ELECTRON_RUN_AS_NODE=1` or a bundled `node.exe`. Deferring this to M4-04 forces rework of the native-module, IPC and supervision choices.
- **Pipe ACLs.** An "ACL-protected named pipe with current-user access controls" cannot be set through Node/libuv APIs, which create pipes with the default security descriptor [R].
- **Credential storage.** Electron `safeStorage` is unavailable to a non-Electron engine process [R].
- **Supervision.** Nothing specifies who restarts the engine if Electron main has exited.

**Correction.** Decide in M1-01:
- **Engine runtime.** Use the same binary in dev and packaged: Electron main spawns `process.execPath` with `ELECTRON_RUN_AS_NODE=1`, detached, profile root as argument. A bundled `node.exe` is the alternative; record the choice.
- **SQLite.** Use `node:sqlite` (verified working on Node 24.19 / SQLite 3.53.3 [L]), which removes native ABI risk. Verify that the selected Electron's bundled Node exposes it [A]. Otherwise use a prebuilt driver rebuilt for Electron.
- **IPC.** Named pipe `\\.\pipe\academic-agent-<profile-hash>` plus a per-launch random token written to a file in the user-private profile dir. The handshake must complete before any data is sent. The first successful `listen` doubles as the single-instance lock.
- **Secrets.** Choose one mechanism for the engine: DPAPI via a maintained module, or Electron main brokering through `safeStorage`. State its threat model.
- **Supervision.** Electron main/tray supervises with backoff. If main is not running, the engine continues; on next launch main attaches. No work is claimed for a period when neither ran.

#### F-08 · P2 · M1-01/M1-03/M1-07 vs M2-01 (`leases.ts`) — fencing is needed in M1 but assigned to M2 **[R]**

**Problem.** M1-03 ("fence late events") and M1-07 (no duplicate final after kill) require attempt fencing, but leases are created in M2-01.

**Correction.** Move a minimal attempt epoch to M1-01: `work_order.current_attempt_id` plus a monotonically increasing `attempt_seq`, checked by compare-and-swap on every event/checkpoint/publish.

**Simplification.** With F-07's single-instance lock, inter-engine leases are unnecessary. M2-01 adds only child-worker heartbeat timeouts.

#### F-09 · P2 · CONTRACTS (transactions/state) — no transition table; state names drift **[R]**

**Problem.**
- `ControlCommand` must "validate transition", but there is no table.
- Pause semantics for an in-flight OpenCode session are "documented safe cancellation semantics" that are never documented.
- Names drift: PRD `NEEDS_AUTH` vs CONTRACTS `WAITING_AUTH` vs SDD `WAITING_SUBMISSION_AUTH`.

**Correction.**
- Add WorkOrder and SubmissionAttempt transition tables: from → to, trigger, actor (engine/user/executor), persisted fields.
- Define pause: stop new steps immediately; abort the active session at the next checkpoint or after a bounded grace period; fence late output.
- Add one canonical enum and map the spec synonyms to it.

#### F-10 · P2 · M3-01, M3-02 — source-access realities missing **[D][R]**

**Problems.**
1. **Comments.** The Classroom API exposes **no comments** (class or private) on announcements or coursework [D]. P-01 "relevant comments" therefore needs the browser read path, or its coverage must show BLOCKED for that surface.
2. **Google OAuth.**
   - A personal Google Cloud project in "Testing" publishing status issues refresh tokens that expire after about 7 days [R; widely documented Google behavior, verify on current docs]. Unattended discovery would then silently become NEEDS_AUTH weekly.
   - Restricted Drive scopes and Workspace-for-Education admin controls may block an unverified app.
3. **Browser reads carry write authority.** A browser read path runs in a session that inherently holds write authority. Google web apps issue POST RPCs even for reads, so method-based blocking does not enforce read-only.

**Correction.** M3-01:
- Make the owner's Cloud project/OAuth setup an explicit, early (₱0) owner step.
- Model token-expiry → NEEDS_AUTH UX.
- Enforce browser read-only as a deny-by-default **action allowlist** in the trusted reader:
  - navigation and DOM reads only;
  - no clicks or form submissions on mutation controls;
  - a dedicated browser profile, distinct from any ChatGPT-worker profile.
- Test that attempts to activate "Turn in", comment or unsubmit are refused.
- Per-surface coverage includes `comments: BLOCKED (API)` when only the API path exists.

#### F-11 · P2 (security) · M6-01 (preflight), M3-03 (policy facts) — model-inferred facts must never enable AUTO_SUBMIT **[R]**

**Problem.** Preflight checks "teacher policy" and "genuine group/uploader role", but the main source for these is M3-03's model interpretation of text. "Unknown blocks" is stated; "inferred" is not distinguished from "known".

**Correction.** Add a sources-of-truth table for each preflight fact:
- native API field;
- explicit student attestation captured in SubmissionPolicy;
- or a model inference.

Model inference may only **block** or raise a HumanAsk; it can never satisfy a mandatory AUTO_SUBMIT condition.

Test: a model-inferred "AI permitted" or "you are the uploader" with no attestation → AUTO_SUBMIT blocked, LOCAL work unaffected.

#### F-12 · P2 · M6-02 — a genuine live Classroom proof is possible but unplanned; receipt/hash semantics are vague **[D][R]**

**Problem.** Both `modifyAttachments` and `turnIn` must be called by the Developer project that created the coursework [D]. For real teacher-created courses the API path is therefore unsupported.

But an **owner-created test course** whose coursework is created through the *same* Cloud project, with a second test student account, makes attach and turn-in genuinely callable. That turns SUBMIT-03 into a live, instructor-owned proof rather than mock-only.

**Correction.** Add this as M6-02's preferred live path, plus concrete receipt semantics:
- Upload the artifact to Drive **without conversion**.
- Verify Drive `md5Checksum` equals the local artifact MD5; store MD5 alongside SHA-256.
- Confirm `studentSubmission.state == TURNED_IN` with the attachment's `driveFile.id` and `submissionHistory`.

For real courses state explicitly: API = SUBMISSION_UNSUPPORTED. A browser-executor route requires its own permitted-ness decision (owner/school policy) before implementation; otherwise MANUAL_HANDOFF.

#### F-13 · P2 · MASTER_PLAN dependency table, M5-01, M6-01 — long-lead external work starts too late; one dependency is inconsistent **[R]**

**Problems.**
- **Long-lead items have weeks of lead time but are reached only at M3, M5 or M6**, although none of them blocks M1 code:
  - OpenCode Console/provider account;
  - Google Cloud project and OAuth consent;
  - the browser-workforce supported-mechanism investigation;
  - the Classroom test course.
- **M5-01 depends on "M4 capability/preferences UI"**, yet a probe needs no UI.
- **M6-01 requires "M4 preferences"**, while MASTER says M6 policy work "may proceed after M2".

**Correction.**
- Add a non-blocking **M0 / parallel spikes** row: owner-side account setup; a time-boxed browser-mechanism probe (M5-01 without UI); a Classroom test-course request.
- Give M5-01 a **pre-declared list of candidate supported mechanisms and an owner decision point** if none is supported. The browser preference is a locked owner outcome, so an implementer cannot waive it, but the owner may need to decide on evidence early.
- Fix the M6-01 prerequisite.

#### F-14 · P2 (question) · M1-02 RouteEvidence, M1-03 broker, DocumentGrant — data-handling terms of free routes **[A]**

**Problem.** Free inference tiers commonly permit provider retention or training on prompts. I did not verify specific provider terms. The PRD makes school/provider data rules binding on document egress, yet RouteEvidence has no data-handling attribute.

**Correction.**
- Add `dataHandling` (retention/training/region, with source and date) to RouteEvidence.
- Make the broker check it against the course/school policy.
- If unknown, apply an explicit owner-approved default. This needs an owner answer, because it can exclude every free route.

#### F-15 · P2 · all milestones — acceptance not objectively measurable; tasks are not session-sized **[R]**

**Problem.** Examples of unmeasurable criteria:
- "academically meaningful" (M1-03);
- "no unresolved material layout finding" (M1-04);
- "measure progress" (M2-02);
- "premium polish" (M4-01).

Tasks are multi-day bundles; the pinned `writing-plans` standard calls for bite-sized tasks with exact interfaces and tests.

**Correction.**
- Give each task a **"Done when"** list: named test files and named test cases, evidence fields, and commands with expected observable outcomes.
- State that the implementer writes a bite-sized task plan at the start of each task (and commits it) before coding. This keeps the milestone plan at its current altitude while making sessions resumable.

#### F-16 · P2 · M4-03 — the code-execution boundary is undefined **[R]**

**Problem.** "Execute through an enforced boundary without secrets, school or arbitrary network authority" is not a design.

**Correction.** Decide among:
- no execution plus static checks;
- Windows Sandbox (Pro/Enterprise only — not universal);
- restricted-token/AppContainer launcher;
- a container (likely not ₱0 / not universally available).

Record the student-machine applicability. Without an enforceable boundary, code deliverables get static/compile-only verification with disclosed limits.

### P3 — Minor / clarification

| ID | Where | Issue | Correction |
|---|---|---|---|
| F-17 | M1-04, M4-04 | LibreOffice exists but not on PATH [L]. Concurrent headless runs contend on one user profile. Distribution prerequisite undecided | Discover via registry/known install paths; run with `-env:UserInstallation=file:///<per-run-dir>`; decide in M4-04 bundle vs prerequisite; never use MS Office automation headlessly |
| F-18 | BASELINE, M1-01 | EPERM root cause is diagnosable: test line 38 uses `symlinkSync(…, 'dir')`, while production uses `'junction'` on win32 (`bootstrap-superpowers.mjs:47`). Dir symlinks need Developer Mode/admin | Fix as a separate developer-tooling commit (use `'junction'` on win32); remove from the product M1-01 task |
| F-19 | IMPLEMENTER_HANDOFF step 2 | References `rtk proxy`, a planner-environment tool not defined in repo AGENTS.md | Remove, or qualify as "only if your environment uses RTK" |
| F-20 | `.agents/skills/.../SKILL.md:12` | Broken code span (`` `docs/BUILD_STATUS.md) ``) | Fix backtick |
| F-21 | M1-06 | "Request revision" exists before the M2-03 revision engine | Define M1 semantics: enqueue a new work order on the same requirement revision with notes; sibling candidate |
| F-22 | M1-07 / WINDOW-02 | No autostart until M4-04 | State that M1's OS-restart test is a manual relaunch |
| F-23 | docs/TDD.md (spec, not plan) | Rows from line 30 (`COST-01`) and line 64 (`SUBMIT-02`) follow blank lines without a header; GitHub renders them as text | Owner/spec hygiene: remove blank lines inside the table |
| F-24 | DEVELOPMENT_WORKFLOW / dev launcher | The OpenCode Superpowers launcher sets `OPENCODE_CONFIG` on a client that may attach to the shared service [A]; `opencode plugin add` writes the **global** config | Out of plan scope: launch dev OpenCode with `--standalone`, never use `plugin add`; F-01 sentinel test protects the runtime |

### OPTIONAL

- **O-1** Prose density: many steps pack 3–4 requirements into one sentence. Splitting them would help resumability more than adding documents.
- **O-2** Consider OS toast notifications for genuine NEEDS_YOU items (P-05 calm UX); not required.
- **O-3** Stored usage: when OpenCode exposes per-message cost/tokens, persist them as the "actual usage" the specs request, instead of leaving usage universally null.

### Proven defects vs assumptions

- **Proven [L]/[D]:** F-01, F-02, F-04, F-05 (interface undocumented), F-10 (comments, POST-for-reads reasoning), F-12 (restriction), F-17, F-18, F-19, F-20, F-23.
- **Design gaps [R]:** F-03, F-06, F-07, F-08, F-09, F-11, F-13, F-15, F-16, F-21, F-22.
- **Open assumptions/questions [A]:**
  - whether hidden agents can be model-pinned in 2.1.4;
  - whether `run --format json` exposes per-message model;
  - whether Electron's bundled Node exposes `node:sqlite`;
  - OAuth testing-mode expiry on current docs;
  - free-route data terms (F-14);
  - the dev launcher behavior (F-24).

## 4. Milestone-by-milestone assessment

| | Readiness | Feasibility | Dependencies | Executability | Testing | Required corrections |
|---|---|---|---|---|---|---|
| **M1** | **Revision required** (M1-01 may start with F-07/F-08) | Feasible on this machine: OpenCode, free-catalog entries, LibreOffice, Node/SQLite present. Live eligibility unproven | Correct order. Fencing misplaced (F-08) | M1-02/03 lack installed-version mechanics; M1-04/05 lack contracts | Strong negative list; exit rule unmeasurable | F-01–F-08, F-15, F-17, F-21, F-22 |
| **M2** | Ready after M1 fixes (minor) | Feasible | Correct; leases move to M1 | Adequate; pause semantics missing | Good race tests | F-08, F-09, F-15 |
| **M3** | Revision required before start | Partly blocked externally (OAuth/admin); comments API-invisible | M3-01 probe should start early | Read-only browser enforcement unspecified | Good coverage cases | F-10, F-13, F-11 (policy facts) |
| **M4** | Ready with corrections | Feasible; packaging depends on F-07 | Fine | M4-03 sandbox undefined | Good accessibility/format negatives | F-07 (decided earlier), F-16, F-17 |
| **M5** | Revision required (sequencing and decision point) | Uncertain: no verified supported ChatGPT web automation interface; ToS-prohibited scraping correctly excluded. Codex CLI path plausible (`exec --json --sandbox --output-schema` [L]) | M4 UI dependency unnecessary | Probe lacks candidate list / exit criteria | Honest live/mock split | F-13, F-14 |
| **M6** | Ready with corrections | Mock: feasible. Live: feasible only on an owner-created same-project test course; real courses unsupported by API | M6-01 prerequisite inconsistency | Good structure | Strong crash/ambiguity tests | F-11, F-12, F-13 |

## 5. Cross-milestone integration issues

1. **RouteEvidence** (M1-02) must carry everything M5-03 and M6 consume: version, config digest, per-agent pins, billing exposure, data handling and audit results. Define it once in CONTRACTS (F-02, F-14).
2. **Readiness Policy** (F-03) is consumed by the M1-06 labels, the M2-02 progress measure, the M4-03 formats, the M5-02 returned artifacts and the M6-01 eligibility. One definition is needed.
3. **CandidateContent** (F-06) is reused by the M5 browser return path ("returned files pass common publication checks").
4. **Runtime topology/IPC/secrets** (F-07) are decided too late. M3 credentials, M6 executor isolation and M4 packaging all depend on them.
5. **Attempt fencing** spans M1 → M2 → M5 (late browser results) → M6 (submission). A single mechanism is needed from M1 (F-08).
6. **State enum** names must be unified across PRD/SDD/CONTRACTS/UI (F-09).

## 6. Security and authorization assessment

- **Cost control.** Intent is excellent; mechanism is insufficient (F-01, F-02, F-04). The verified paid implicit default makes this the top risk.
- **Developer/runtime separation.** Not enforced by the plan as written (F-01). The live global config already contains an unrelated MCP server, and the shared service would hand it to workers. Must be fixed by code plus a sentinel test.
- **Worker confinement.** Needs to be concretely hard-policy-based (F-05). M1 can be no-shell/no-network, which is a large safety simplification.
- **Credentials.**
  - Runtime OpenCode auth needs isolation and worker-read denial (F-04).
  - The engine secret store needs a decision (F-07).
  - The school browser read profile must be separate from the ChatGPT worker profile (F-10).
- **Source integrity.** Good (immutable revisions, untrusted content). Add the comments coverage gap (F-10).
- **School submission.** The design is sound:
  - separate executor;
  - exact hash/revision/policy binding;
  - intent-before-mutation;
  - no blind retry.

  Add sources-of-truth (F-11) and concrete Drive/Classroom receipt semantics (F-12).
- **Data egress.** Free-route data-handling terms are unmodelled (F-14).

No P0 issue was found. The plan never authorizes an unsafe action, and its fail-closed language would *eventually* stop the F-01/F-02 failures — but only if the implementer discovers them. That is not dependable enough for the top-priority invariant.

## 7. First milestone readiness

**Could a capable implementer begin M1 immediately and realistically produce the verified result using only the repository and these plans? No.**

- **M1-01** (storage/process foundation) can begin now if it adopts the F-07 runtime/IPC decisions and the F-08 attempt epoch.
- **M1-02/M1-03** would, as written, likely either stall or produce a false isolation/free pass, because the plan omits five verified behaviors:
  - the shared service ignores client env;
  - the default is paid;
  - cost is tiered;
  - policies are provider-granular;
  - providers are absent in an isolated data dir.
- **M1-04/M1-05** have no content contract and no readiness rule, so "done" is undefined.

**Correct first:** F-01, F-02, F-03, F-04, F-05, F-06, then F-07/F-08 for M1-01.

## 8. Required planner revisions (prioritized)

**Mandatory before M1-02 onward:**
1. F-01 — runtime OpenCode isolation via private server + XDG/OPENCODE_DB; sentinel test; system-config/Console detection; wrapper refusing bare invocations. *M1-02, M1-03, CONTRACTS, MASTER risk table, BASELINE.*
2. F-02 — gate algorithm: structured catalog, all-tier FREE rule, per-agent pinning incl. hidden agents, policies, billing exposure, event audit, fixtures. *M1-02, CONTRACTS.*
3. F-04 — runtime provider onboarding/auth isolation and Model-access status. *M1-02, M1-06.*
4. F-05 — invocation interface criteria, hard-policy capability set for M1 (no shell/network), tree kill. *M1-03.*
5. F-03 — Readiness Policy v1 and publish outcomes, non-progress rule. *CONTRACTS, M1-04, M1-05.*
6. F-06 — CandidateContent v1 + progress.json resume contract. *CONTRACTS, M1-03, M1-04, M1-07.*

**Mandatory before M1-01 is committed as the foundation:**
7. F-07 — engine runtime, SQLite driver, pipe+token IPC, singleton, secret store, supervision. *M1-01, M1-06, CONTRACTS, M4-04.*
8. F-08 — move attempt epoch into M1-01; simplify M2-01 leases. *M1-01, M2-01, CONTRACTS.*

**Mandatory before the affected milestone:**
9. F-09 — transition tables, pause semantics, canonical state enum. *CONTRACTS (before M2).*
10. F-13 — parallel M0 spikes, M5-01 candidate list and owner decision point, M6-01 prerequisite fix. *MASTER_PLAN, M5, M6.*
11. F-10 — source-access realities. *M3-01/02.*
12. F-11 — preflight sources-of-truth. *M6-01, M3-03.*
13. F-12 — same-project test course and Drive/Classroom receipt semantics. *M6-02/03.*
14. F-16 — code-execution boundary. *M4-03.*
15. F-15 — "Done when" lists per task, and a bite-sized task plan at task start. *All milestones, IMPLEMENTER_HANDOFF.*
16. F-14 — RouteEvidence `dataHandling` + owner question. *M1-02, CONTRACTS.*

**Recommended (non-blocking):** F-17, F-18, F-19, F-20, F-21, F-22, F-23 (owner/spec), F-24 (dev tooling), O-1 to O-3.

## 9. Final recommendation

**Return to the planner for targeted revision.**
- **Full re-review is not needed.** Re-review only CONTRACTS, MASTER_PLAN (dependency/risk tables), M1 in full, and the edited sections of M2-01, M3-01/02, M4-03/04, M5-01, M6-01/02, BASELINE and IMPLEMENTER_HANDOFF.
- **Unaffected and accepted as-is:** BLOCKER_PROTOCOL, TRACEABILITY (beyond adding new IDs), the M2-02/03/04 bodies, M3-03/04, M4-01/02, M5-02 to M5-04, M6-03/04.
- **Optional parallel start.** If the owner wants momentum, M1-01 may start in parallel under explicit owner approval, constrained to the F-07/F-08 decisions above.

## 10. Ready-to-paste planner feedback prompt

```text
To: Lead Implementation Planner and Systems Architect — Academic Agent

Independent review of plan P1 at commit 66d321cfe466890014114e523c677fc13132745a
(branch codex/implementation-planning) by Claude Code Opus 5.5 is complete.
Full report: branch review/66d321c-opus, file docs/implementation/reviews/66d321c-opus.md.

VERDICT: REVISION REQUIRED (targeted; no full rewrite). No P0 found. The package's
coverage, invariants, traceability (57/57 TDD IDs) and blocker protocol are sound
and should be preserved. The settled product vision, standing document authority,
supported-web preference, OpenCode-free-only independence, optional Codex, ₱0,
LOCAL_ONLY default and configured submission are NOT in question.

Core problem: M1-02/M1-03 are planned against an incorrect model of the installed
OpenCode v2.1.4. Verified read-only on the dev machine (no inference):
 (a) run/models/api default to a SHARED per-user background service that owns
     config/integrations/permissions; a read-only `opencode debug config` auto-started
     it, and XDG_CONFIG_HOME/OPENCODE_CONFIG/OPENCODE_CONFIG_DIR on the caller had no
     effect; the user's global config (incl. an unrelated third-party MCP server)
     stayed active. Under `--standalone`, XDG_CONFIG_HOME DID isolate config.
 (b) An isolated XDG_DATA_HOME exposes zero providers (auth lives in the data dir).
 (c) GET /api/model/default resolves to a PAID openrouter model on this machine.
 (d) model cost is an ARRAY OF CONTEXT TIERS; 35 of 475 entries are zero-input.
 (e) Hard `policies` (provider.use / integration.use / tool.use) are provider-
     granular; openrouter and opencode serve both free and paid models; global/system
     /Console policies outrank project config. Hidden agents compaction/title/summary
     exist; subagents inherit the session model; websearch.providers is a route.
 (f) Structured API exists via `opencode api --standalone`: model.list, provider.list,
     agent.list, config.get, event.subscribe, session.permission.reply.

MANDATORY CORRECTIONS (finding IDs refer to the report):
1. F-01 (M1-02/03/07, CONTRACTS, MASTER risks, BASELINE): runtime OpenCode never uses
   the shared service — always --standalone or an app-owned `opencode serve` (prefer
   --stdio) with XDG_CONFIG/DATA/STATE/CACHE_HOME and OPENCODE_DB inside the profile;
   verify via GET /api/config that only app sources load; detect %ProgramData%\opencode
   and Console policies; code wrapper refuses bare `opencode` spawns; sentinel MCP/
   plugin in real global config must not reach runtime; bind OpenCode version, re-check
   on upgrade.
2. F-02 (M1-02, CONTRACTS checkRoute/RouteEvidence): specify the gate — structured
   catalog; FREE only if every cost tier is 0 for input/output/cache.read/cache.write
   with no unknown fields; generated config pins model on root and EVERY reachable agent
   incl. hidden compaction/title/summary (verify keys; disable or block if unpinnable);
   deny unpinned subagents; policies deny providers except required, deny mcp:*,
   plugin:*, skill:*, websearch unless proven free/egress-eligible; record provider
   account billing exposure (unknown = exposed); runtime event audit asserting every
   message (incl. child sessions) used an approved model with cost 0, abort+block on
   violation; post-run `stats --cost --json` cross-check; fixtures for paid default,
   tier-2 cost, mixed provider, unpinnable hidden agent, websearch, config drift.
3. F-04 (M1-02, M1-06): runtime provider onboarding (auth into the isolated data dir or
   key from OS credential store injected only into the private server), billing-exposure
   capture, desktop "Model access" status, deny worker reads of runtime data dir.
4. F-05 (M1-03): choose invocation by criteria (per-message model incl. children,
   deterministic permission replies, abort, tree kill) — likely private server + HTTP
   API; express all restrictions as hard policies; M1 worker = workspace-only read/edit,
   no shell, no web, no MCP/plugins/skills; unanswered asks denied; Windows tree kill
   (taskkill /T /F or Job Object) with no orphaned opencode server; defer OS sandbox to
   M4-03.
5. F-03 (CONTRACTS, M1-04, M1-05): Readiness Policy v1 table (mandatory deterministic,
   mandatory rubric, visual = deterministic + optional eligible vision else disclosed
   UNKNOWN, advisory); publish outcomes PREPARED_PRIVATE vs DRAFT_INCOMPLETE; non-
   progress rule = two consecutive revisions without reducing failing mandatory items.
6. F-06 (CONTRACTS, M1-03/04/07): CandidateContent v1 (content.md constrained subset,
   references.json bound to packet IDs, progress.json for fresh-session resume) with
   JSON schema and tests.
7. F-07 (M1-01, M1-06, CONTRACTS, M4-04): decide now — engine = process.execPath with
   ELECTRON_RUN_AS_NODE=1 spawned detached (or bundled node.exe); node:sqlite (verified
   on Node 24.19/SQLite 3.53.3; verify Electron's Node) or Electron-rebuilt driver;
   named pipe + per-launch token in user-private file (Node cannot set pipe DACLs);
   listen-as-singleton; engine secret store mechanism; supervision when Electron main
   is absent.
8. F-08 (M1-01, M2-01, CONTRACTS): attempt epoch/CAS fencing in M1-01; M2 adds only
   child heartbeat timeouts (no inter-engine leases needed).
9. F-09 (CONTRACTS): WorkOrder and SubmissionAttempt transition tables; defined pause/
   cancel semantics for in-flight sessions; one canonical state enum mapping NEEDS_AUTH
   / WAITING_AUTH / WAITING_SUBMISSION_AUTH.
10. F-13 (MASTER_PLAN, M5-01, M6-01): add non-blocking parallel M0 spikes (OpenCode
    Console/provider account, Google Cloud project/OAuth consent, browser-mechanism probe
    without UI, Classroom test course); M5-01 gets a pre-declared candidate-mechanism list,
    exit criteria and an OWNER decision point if none is supported; fix M6-01
    prerequisite to match MASTER.
11. F-10 (M3-01/02): Classroom API has no comments (coverage BLOCKED or browser read);
    Cloud project + OAuth Testing-mode ~7-day refresh expiry → NEEDS_AUTH UX; school admin
    blocks; browser read-only enforced as a deny-by-default action allowlist in the
    trusted reader with a dedicated profile (Google uses POST for reads); tests that
    Turn in/comment/unsubmit are refused.
12. F-11 (M6-01, M3-03): sources-of-truth per preflight fact; model inference may block
    or ask, never satisfy an AUTO_SUBMIT condition; test.
13. F-12 (M6-02/03): preferred live proof = owner-created test course whose coursework is
    created by the SAME Cloud project + test student (modifyAttachments/turnIn are
    project-restricted, verified); receipt = TURNED_IN + driveFile.id + submissionHistory
    + Drive md5Checksum equal to local MD5 (upload without conversion); real courses:
    API = SUBMISSION_UNSUPPORTED, browser executor needs a separate permitted-ness
    decision, else MANUAL_HANDOFF.
14. F-16 (M4-03): decide the code-execution boundary and its student-machine availability.
15. F-15 (all milestones, IMPLEMENTER_HANDOFF): per-task "Done when" lists (named tests,
    evidence fields, commands/expected observables); implementer writes and commits a
    bite-sized task plan at task start.
16. F-14 (M1-02, CONTRACTS): RouteEvidence.dataHandling (retention/training/region,
    source/date) checked by the broker; raise the owner question for the unknown default.

RECOMMENDED: F-17 LibreOffice discovery (not on PATH here) + per-run UserInstallation;
F-18 fix test line 38 'dir'→'junction' on win32 as separate dev-tooling commit; F-19
remove/qualify `rtk proxy`; F-20 SKILL.md:12 backtick; F-21 M1 request-revision
semantics; F-22 M1 OS restart = manual relaunch; F-24 note dev-launcher/shared-service
risk in DEVELOPMENT_WORKFLOW. (F-23 TDD table rendering is an owner/spec fix.)

PRESERVE unchanged: BLOCKER_PROTOCOL, TRACEABILITY structure, M2-02/03/04 bodies,
M3-03/04, M4-01/02, M5-02–04, M6-03/04, all locked product outcomes.

PROCESS:
- Record a disposition per finding (accepted/rejected/deferred + rationale) in
  docs/implementation/reviews/66d321c-dispositions.md; any rejection needs evidence.
- Re-verify facts (a)–(f) yourself with `opencode api --standalone` before encoding them;
  mark anything you could not verify as an open M1-02 obligation, not a fact. Do not run
  inference. Leave the shared service in its prior state.
- Update TRACEABILITY for new/moved tasks, rerun your link/ID consistency check, and
  re-check dependency arrows (M1-01 fencing, M5-01, M6-01, new M0 row).
- Commit as P2 on codex/implementation-planning; return: new full SHA, change summary
  per finding ID, list of edited files/sections, consistency-check output, and any open
  owner questions (at minimum F-13 browser decision point and F-14 data handling).
- Request re-review of: CONTRACTS, MASTER_PLAN tables, M1 (full), and edited sections of
  M2-01, M3-01/02, M4-03/04, M5-01, M6-01/02, BASELINE, IMPLEMENTER_HANDOFF.

Approval of any revision grants no account access, paid inference or school-mutation
authority.
```

### Coverage omissions and residual risks

**Omissions:**
- runtime provider onboarding;
- comments surface;
- OAuth token lifetime;
- free-route data terms;
- engine packaging runtime;
- code sandbox;
- pause semantics;
- a canonical state enum.

**Residual risks after revision:**
- Free models may be unavailable or too weak for a sourced 1,000-word report with tool use.
- Free-tier rate limits.
- **Supported ChatGPT web-chat automation likely does not exist within provider terms.** The owner should expect a decision.
- School admin OAuth blocks.
- Real-course submission unsupported by API.
- LibreOffice distribution size.
- OpenCode 2.x interface churn: pin a version range and keep the installed-interface detection.
