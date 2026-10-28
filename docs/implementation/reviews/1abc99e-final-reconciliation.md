# Final reconciliation — P2 `1abc99e` → P3

**Status: P3 FINAL — reviewer-finalized; recommended for owner release; NOT yet released.**

## Scope and authorship

| Item | Detail |
|---|---|
| Author | Claude Code, model Opus 5.5 (`claude-opus-5-5`), 2026-10-28, on the owner's Windows 11 Pro machine |
| Original review | The same reviewer independently reviewed P1 (`66d321c`); that report is preserved unchanged in [66d321c-opus.md](66d321c-opus.md) |
| This document | (1) reconciles the planner's P2 (`1abc99e`) against that review; (2) records the defects the reviewer then **corrected directly** as final plan editor (P3) |
| P3 content commit | `da0370bb0682b9e8661f0398e543f5f9560b7dc3` |
| P3.1 | Handoff-only addition at the owner's request: development orchestration (one lead, worktree-isolated helpers, risk-based assignment, cross-family review), OpenCode development cost safety, session stop/handoff protocol and Resume Prompt. No plan content changed; reviewer-authored, self-checked |
| Independence | The P2 reconciliation is independent of P2's author. **The P3 edits are reviewer-authored and only self-checked; they were not independently reviewed.** |
| Superpowers | Not natively active in this harness; vendor skill files were consulted by direct read only |
| Not done | No model inference, login, account/permission change, shared-service start, package installation, school access or application code change |

## 1. Original findings — final status

**Status key:**
- **RESOLVED**: the plan is correct now.
- **GATE**: the plan is correct; proof is an implementation obligation in the named task.
- **DEFERRED**: tracked outside this planning scope, intentionally.

| ID | P2 handling (independently checked) | P3 action | Final status |
|---|---|---|---|
| F-01 shared-service isolation | Private `--standalone`/owned `serve`, all XDG/DB roots, `/api/config` verification, wrapper, system/Console detection | Added full v2.1.4 config-surface table; unclassified key → UNVERIFIED_CONFIG | RESOLVED · GATE M1-02 (sentinel, effective policy) |
| F-02 free-route primitives | All-tier FREE, per-agent pins, billing exposure, provider≠model, audit is detective | Added catalog closure (model-level `disabled`, default inside FREE set, switchModel rejection, all checkable without inference) and the first-observation rule | RESOLVED · GATE M1-02/07 |
| F-03 readiness rule | Readiness Policy v1; mandatory FAIL **or** UNKNOWN blocks; subjective vision nonblocking but detected defects mandatory | Accepted the stricter rule; enum `ArtifactReadiness` added | RESOLVED |
| F-04 runtime onboarding | Isolated onboarding, Model access UI, auth roots denied | DPAPI helper owned by M1-02 and specified; M0-01 recommends a NO_CHARGE_CAPABILITY account | RESOLVED · GATE M0-01/M1-02 |
| F-05 invocation/confinement | Criteria-based invocation, hard policies, no shell/web, tree kill | Named cases `unexpected-ask-denied-within-timeout` etc. | RESOLVED · GATE M1-03 |
| F-06 content contract | CandidateContent v1 + JSON Schema + resume rules | Added files to M1-03; corrected "JSON schema for content.md" → AST allowlist; added `candidate-content` tests | RESOLVED |
| F-07 runtime topology | Bundled Node 24 + `node:sqlite`, pipe + mutual token, DPAPI, supervision only while main is present | Verified pipe EADDRINUSE singleton and DPAPI round-trip; split ownership M1-01/M1-02/M1-06 | RESOLVED · GATE M4-04 packaged binary |
| F-08 fencing in M1 | Attempt CAS in the first migration; M2 heartbeat only | — | RESOLVED |
| F-09 transitions | Tables, pause ≤5 s then tree kill, canonical auth mapping | Canonical enums added (CANCELLED, DRAFT_INCOMPLETE, BLOCKED were used but unlisted); added UNCERTAIN→ELIGIBLE on proven non-occurrence; NEEDS_YOU resume trigger explicit | RESOLVED |
| F-10 source realities | Comments BLOCKED(API), Testing 7-day refresh, browser action allowlist, dedicated profile | — | RESOLVED · GATE M0-02/M3-01 |
| F-11 preflight facts | Authoritative-fact table; inference may only veto/ask | — | RESOLVED |
| F-12 live Classroom proof | Same-project controlled course; exact binary receipt. The planner narrowed my "real courses unsupported" claim to *unassociated* coursework, which is correct | — | RESOLVED · GATE M0-04/M6-02 |
| F-13 browser sequencing | M0-03 two-hour candidate probe; owner decision point; target never silently waived | M5-01 settings UI moved out (no M4 dependency) | RESOLVED as process; **owner decision pending** (release scope only) |
| F-14 data handling | `dataHandling` evidence; owner answered "block real coursework until verified" | Clarified that the committed synthetic public packet is not coursework | RESOLVED |
| F-15 measurable Done-when | Done-when per task | Normalized all 27 blocks; conventions defined once in MASTER; runner decided, so commands are executable | RESOLVED |
| F-16 code sandbox | Opt-in Windows Sandbox; static-only = execution gap | — | RESOLVED · GATE M4-03 |
| F-17 LibreOffice | Known-path discovery, per-run UserInstallation, owner-installed prerequisite | Added default toolchain candidates (to verify before pinning) | RESOLVED |
| F-18 EPERM fixture | Diagnosed; fix deferred to developer tooling | — | DEFERRED (tooling). Suite stays 3/4; never reported green |
| F-19 `rtk` | Qualified as optional | — | RESOLVED |
| F-20 SKILL typo | Fixed | — | RESOLVED |
| F-21 M1 revision semantics | New order on the same revision, sibling candidate | — | RESOLVED |
| F-22 M1 OS restart | Manual relaunch | — | RESOLVED |
| F-23 TDD table | Formatting-only fix | Checker verifies the table is contiguous with 57 rows | RESOLVED |
| F-24 dev launcher | Caveat documented; code fix deferred | — | DEFERRED (tooling) |
| O-1/O-2/O-3 | Accepted / deferred / accepted | — | As recorded by the planner |

## 2. New defects found in P2 and corrected in P3

| ID | Sev | Defect in P2 | Correction (files) |
|---|---|---|---|
| N-01 | P1 | M1-01 and M1-06 both owned pipe/token/DPAPI/supervision, and M1-01 required Electron main before M1-06 creates it | Ownership split: M1-01 engine side, M1-02 DPAPI, M1-06 Electron side; files/tests realigned (`engine-ipc`, `dpapi-helper`) — M1, CONTRACTS, HANDOFF, TRACEABILITY |
| N-02 | P1 | Runner undecided ("such as Vitest if selected") while all 27 commands hard-coded Vitest | Decided `node --test` (verified with `node:sqlite` on v24.19.0; zero dependencies; matches existing repo tests), erasable TS constraint, Playwright Electron E2E validated in M1-06; every command updated — M1, all milestones, MASTER, HANDOFF |
| N-03 | P1 | No rule for the first live run although hidden-route pinning can only be observed during inference; the provider-granular gap had no concrete model-level control | Catalog closure via [schema] `providers.<id>.models.<id>.disabled`, `/api/model/default` ∈ FREE set, `switchModel` rejection, all without inference; first-observation rule; M0-01 NO_CHARGE_CAPABILITY recommendation — CONTRACTS, M1-02, M0-01, MASTER risks |
| N-04 | P1 | Config surface incomplete: [schema] `warming` (possible background requests), `share`, `update`, `references`, `instructions`, `enterprise`, `commands` were not addressed | v2.1.4 config-surface table with explicit values; unclassified key → UNVERIFIED_CONFIG — CONTRACTS, M1-02, MASTER risks |
| N-05 | P2 | State list missing CANCELLED/DRAFT_INCOMPLETE/BLOCKED; no single enum; no path from SUBMISSION_UNCERTAIN on proven non-occurrence | Canonical `WorkOrderState`/`ArtifactReadiness`/`SubmissionState` in `states.ts`; transitions completed — CONTRACTS |
| N-06 | P2 | DPAPI helper unspecified ("executable/script") | Inbox PowerShell 5.1 via `%SystemRoot%`, constant `-EncodedCommand` script, stdin payload, Constrained Language Mode → SECRET_STORE_UNAVAILABLE ([verified] round-trip) — CONTRACTS, M1-02 |
| N-07 | P2 | "JSON schemas for content.md"; CandidateContent files missing from M1-03 file list | AST allowlist for Markdown; contract/schema/test files listed — M1-03 |
| N-08 | P3 | No concrete render/position/page-image candidates | Default candidates (`docx`, `soffice --convert-to pdf`, `pdfjs-dist`, pdf.js page images) with verify-before-pin — M1-04 |
| N-09 | P3 | M5-01 file list included settings UI despite "no M4 dependency" | UI integration attributed to M4-02 — M5-01 |
| N-10 | P3 | MASTER M6 row said "after M1–M5" while M6-01/02/03 backend runs after M2 | Row corrected — MASTER |
| N-11 | P3 | Stale "lease behavior" in M2 checkpoint | → attempt fencing/child heartbeat — M2 |
| N-12 | P2 | The same three boilerplate sentences repeated in all 27 Done-when blocks, obscuring the task-specific checks; "named cases" was ambiguous with respect to the other tests in the task body | Normalized blocks; MASTER defines once: minimum named cases + all body tests, standard evidence fields, completion rule |
| N-13 | P2 | No path to release: every document said "awaiting independent review", and no record distinguished independent review from reviewer edits | Status lines, MASTER lineage, HANDOFF release table, REVIEW_PACKET approval record and optional delta-review prompt |
| N-14 | P3 | Handoff lacked a concrete first-session sequence | Added an 8-step M1-01 sequence — HANDOFF |

## 3. Facts vs proposals vs proof obligations

- **Observed facts** are in BASELINE (P1, P2, P3 sections). P3 observed:
  - `node --test` on TypeScript with `node:sqlite` works;
  - a second pipe `listen` fails with EADDRINUSE;
  - the DPAPI round-trip works through PowerShell 5.1 in FullLanguage mode;
  - the v2.1.4 config/agent/model/compaction schema keys;
  - the codex-cli 0.165.0 exec flags.

  Earlier runs observed the shared-service env-ignore behavior, the unrelated global MCP server, the paid implicit default, tiered costs, zero providers under isolation, and LibreOffice not on PATH.
- **[schema] declarations** — per-agent `model`/`disabled`, model `disabled`, compaction model/cost — are **not** proof of enforcement. Each is a named M1-02/M1-03 gate.
- **[proposed] choices** are ordinary decisions an implementer may swap with a recorded reason and synchronized references: Playwright, `docx`, `pdfjs-dist`, page-image method, file paths.
- **Live proofs** are implementation obligations, not plan defects: free-model run, browser mechanism, Classroom read/submit, Sandbox, packaged binary.

## 4. Checks run on the final package

Checker: `check-package.mjs` (a reviewer scratch script, not committed). It checks:
- task headings and expanded task references (ranges such as `M1-01–07`);
- each task's prerequisite line: forward-milestone edges, later-task edges, and cycles;
- relative links and anchors;
- TDD IDs against TRACEABILITY rows and owners, and TDD table contiguity;
- every state-like token against the canonical enums;
- that every status line is P3;
- the structure of all 27 Done-when blocks;
- stale terms (`vitest`, leases, old `ipc.test.ts`, "JSON schemas for content.md", awaiting-review status).

The preserved original review is excluded from all checks. The P2 dispositions file is excluded from the status, state-token and stale-term checks only.

Results from the final run are in §4a.

### 4a. Final checker output (actual run, exit 0)

```text
files 17 · tasks 31 (M0-01…M0-04, M1-01…M6-04) · task references checked 183
prerequisite edges 41 · forward-milestone edges 0 · same-milestone later-task edges 0 · cycles 0
relative links/anchors checked 43 · missing 0
TDD IDs 57 · TRACEABILITY rows 57 · unmapped 0 · rows without owner 0 · TDD table contiguous
canonical state values 26 · non-canonical state tokens 0
status lines not P3 0 · Done-when blocks 27, each with Test/Command/Evidence lines
stale terms (vitest, leases, old ipc.test.ts, content.md JSON schema, awaiting-review status) 0
NO PROBLEMS
```

**First-run defects.** The first run found real defects: missing reconciliation link targets, unrewritten HANDOFF/REVIEW_PACKET status lines, and a Vitest reference in HANDOFF. These were fixed. It also produced two checker false positives, now corrected:
- M0 **Output** clauses were parsed as prerequisites, which created the apparent M0-03↔M5-01 cycle;
- `engine-ipc.test.ts` matched the old `ipc.test.ts` pattern.

**Additional verification:**
- **Named test cases (P2 → P3):** 104 → 120. The only removal is `singleton-auth-before-data`, intentionally renamed `auth-before-any-data` in M1-01's `engine-ipc` test. `dpapi-roundtrip-no-plaintext` moved to M1-02.
- **Whitespace/EOL churn:** none (`git diff --ignore-cr-at-eol --numstat`).
- **Scope:**
  - only Markdown files under `docs/` changed;
  - `docs/{DECISIONS,PRD,SDD,TDD}.md` are unchanged since P2;
  - [66d321c-opus.md](66d321c-opus.md) is byte-identical to `d0a849a`;
  - the OpenCode shared service was `stopped` before and after.

## 5. Remaining genuine blockers (not plan defects)

| Blocker | Kind | Effect |
|---|---|---|
| Runtime provider account, and its data terms, for live inference (M0-01) | External / owner authorization | M1-07 live proof waits; M1-01…M1-06 deterministic work proceeds |
| Catalog-closure / hidden-route enforcement on v2.1.4 (M1-02) | Implementation proof | If neither closure nor a NO_CHARGE_CAPABILITY account can be established, live inference stays blocked (fail-closed by design) |
| F-13 browser-workforce scope decision | Owner decision | Affects only the full first-release claim; not M1–M4 |
| Google OAuth/admin (M0-02/M3), controlled Classroom test course (M0-04/M6), Windows Sandbox (M4-03), packaged runtime (M4-04) | External / environment | Live claims for those milestones only |
| Bootstrap fixture EPERM, dev-launcher shared-service caveat | Developer tooling (deferred) | Never reported green; not a product prerequisite |

## 6. Verdict

**No blocking planning defects remain known after P3.**
- The package is internally consistent per §4a.
- It preserves every locked product outcome: autonomy, supported-web preference, independent OpenCode-free-only, optional Codex, zero added spend, standing relevant-document authority, private default and independently configured submission.
- It gives the implementer a concrete start (M1-01 first-session sequence), coherent interfaces, measurable completion gates and honest external prerequisites.

**Recommendation:** owner release to implementation at the P3 head commit.

**Caveat:** this verdict covers the reviewer's own P3 edits only as a self-check. The owner may commission the optional delta review in REVIEW_PACKET before release.
