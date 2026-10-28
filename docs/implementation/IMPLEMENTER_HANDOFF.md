# Implementer entry point

**Status: P3 FINAL — reviewer-finalized; recommended for owner release; NOT yet released.**

## Release record

**Plan lineage:**
- P1 `66d321c` was independently reviewed by Claude Code Opus 5.5: REVISION REQUIRED ([report](reviews/66d321c-opus.md)).
- P2 `1abc99e` was the planner's revision ([dispositions](reviews/66d321c-dispositions.md)).
- P3 was finalized by the same reviewer ([final reconciliation](reviews/1abc99e-final-reconciliation.md)).

**What is independent:** the P3 edits are reviewer-authored and were self-checked only. They were not independently reviewed.

| Field | Value |
|---|---|
| P3 content commit | `da0370bb0682b9e8661f0398e543f5f9560b7dc3`, followed by a lineage-only commit and the P3.1 handoff commit (development orchestration, session protocol and Resume Prompt; no plan content change). Release the **current head of `codex/implementation-planning`**, which contains all three |
| Owner release of an exact commit | Release 99b47e95621f98d9e3ce52b066585701441babd7 to implementation. (Owner instruction, 2026-10-29) |
| Released plan commit | `99b47e95621f98d9e3ce52b066585701441babd7` |
| Implementation authorized | **yes**, on `codex/implementation`, created from the released commit |

**Start condition.** An implementer starts only when the owner writes an explicit release naming the exact commit. Record that release in the table above, in a documentation-only commit, before coding.

**Optional extra step.** The owner may first commission an independent review of `1abc99e..<P3 commit>`. Release grants no account access, spending, inference beyond the plan's gates, or school-write authority.

## Initialize and read

1. **Check the checkout.** Inspect branch and status, and preserve unrelated dirty work. Read root `AGENTS.md` and load `.agents/skills/academic-agent-development/SKILL.md`, natively or by file fallback.
2. **Developer tooling.** Follow `docs/DEVELOPMENT_WORKFLOW.md` and `tools/development/README.md`.
   - Existing commands: `node tools/development/bootstrap-superpowers.mjs install`, then `check`.
   - Native plugin activation is different from readable link files; report which one you actually have.
   - `rtk proxy` is optional and harness-specific, not a repository dependency.
   - Never use the developer OpenCode launcher or its config for coursework.
3. **Confirm the release.** It must name the plan commit you are executing.
4. **Read the plan:** this file, MASTER_PLAN (especially "Verification and evidence" conventions), CONTRACTS, BASELINE, BLOCKER_PROTOCOL, TRACEABILITY and the assigned milestone.
5. **Read the specs for M1:** DECISIONS, the relevant PRD/SDD/TDD sections and Issue #1. Later focused tasks read only cited sections plus current code. No historical research dump is needed.
6. **First product task: M1-01**, in [M1](MILESTONES/01-free-artifact-and-recovery.md).
   - [M0](MILESTONES/00-prerequisites-and-capability-spikes.md) tracks run in parallel without delaying M1, and never perform account setup or mutations without the owner's separate authority.
   - Complete M1-01 through M1-07 for the first proof; scaffolding alone is not M1.

## Task execution and evidence

**Task graph.**
- Task IDs M0-01…M0-04 and M1-01…M6-04 are stable.
- Each task's prerequisite line defines the execution graph, which was checked acyclic in P3. Task numbering never authorizes skipping a stated prerequisite.
- Check boxes record work; they never replace verification.
- All source/test paths are proposed until created. If you organize files differently, update the plan references in the same commit.

**Execution note at task start.** Commit a short note at `docs/implementation/tasks/<task-id>.md` containing:
- the released plan commit;
- current files and interfaces;
- the next few checkable steps;
- the Done-when cases;
- validated commands;
- the last checkpoint.

Keep it short and update it as evidence arrives. It is not a second architecture plan.

**Loop.** For each step: write a failing behavioral test → implement the smallest slice → run the tests → record evidence → make a focused commit.

**Test runner (decided).**
- Engine/contracts tests use `node --test` directly on `.ts` files, verified on Node v24.19.0. Code must use erasable TypeScript only (no `enum`, `namespace` or parameter properties) and `.ts` import specifiers.
- Desktop E2E uses Playwright's Electron support behind `npm run test:e2e`, which M1-06 must validate before use.
- No application script exists until M1-01 creates it.

**Runtime ownership in M1.**
- M1-01: engine side — bundled Node 24 + `node:sqlite`, pipe server and EADDRINUSE singleton, launch token, server half of the handshake, attempt CAS.
- M1-02: private OpenCode runtime and DPAPI helper (inbox PowerShell 5.1, fail closed).
- M1-06: Electron side — spawn/attach, client half of the handshake, tray supervision.

**Cost gate.** Read the CONTRACTS sections on the private runtime, config surface and catalog closure before M1-02.
- **First live inference** is allowed only after catalog closure passes, or with a NO_CHARGE_CAPABILITY provider account.
- **Unknowns block:** an unverified hidden route, permission boundary or data term blocks the route.
- **Readiness:** CandidateContent v1 and Readiness Policy v1 govern file handoff and readiness. DRAFT_INCOMPLETE is useful output but is not ready.

**Owner decisions in force:**
- **F-14:** unknown retention/training terms block real coursework until verified. The committed synthetic public M1 packet is not coursework.
- **F-13 (pending):** if M0-03/M5-01 find no supported browser mechanism, keep the browser target as an explicit blocker and continue the independent OpenCode path. Ask the owner for a scope decision; no answer grants a waiver.
- **Code execution:** uses an approved Windows Sandbox when available. Static-only checks never count as executed-code acceptance.
- **OS restart:** M1 uses a manual relaunch; M4 adds opt-in autostart.

**Private data.** Keep runtime data outside Git. Commit only sanitized fixtures, tests/code and concise evidence summaries.

**BUILD_STATUS.** Update it only for implemented, verified behavior. Mocks are never integration proof.

**Before each commit:**
- Inspect the diff for credentials, private school data and unrelated changes.
- Stage explicit paths and run the relevant checks.
- Never rewrite unrelated history.
- The pre-existing bootstrap fixture failure (`tests/superpowers-bootstrap.test.mjs`, EPERM from a `dir` symlink) stays a separately tracked developer-tooling defect until fixed. Never report the suite green while it fails.

## Ordinary decisions and review

**Ordinary decisions are yours:** compatible libraries, local organization, styles and minor improvements.

**These go through BLOCKER_PROTOCOL and re-review:** material changes to architecture, security/cost/egress boundaries, external actions, dependencies or acceptance.

**Only the owner** can change locked outcomes or grant spending and permissions.

**Milestone exit.** A milestone exits only with its integrated evidence and negative cases. A missing live environment stays an explicit LIVE_BLOCKED item with local/mock progress labeled as such.

**After an interruption:**
1. Inspect Git status, BUILD_STATUS, task notes and the saved checkpoint.
2. Resolve any pending publication journal and any uncertain remote mutation first.
3. Resume the next safe action, preserving human changes.

## First-session sequence (M1-01)

1. Verify the release record and the branch.
2. Write `docs/implementation/tasks/M1-01.md`.
3. Create the root `package.json`, `tsconfig.json` (`erasableSyntaxOnly`, `.ts` import options) and the empty `tests/{unit,integration}` folders.
4. Make `node --test` and `tsc --noEmit` run on an empty suite.
5. Write the failing `store-recovery` cases, then the migration, transactions, journal and attempt CAS.
6. Write the failing `engine-ipc` cases, then the pipe server, singleton, token record and server handshake.
7. Run the headless engine launch/reopen procedure; record the outputs and the DB location.
8. Commit with evidence, then proceed to M1-02.

## Development orchestration and session protocol

These rules govern the **development** harness only (for example Codex CLI as lead, with helper agents from Codex, Claude Code or OpenCode). They never configure the product runtime, and no developer tool, skill or config is used to run student coursework.

**One lead, many bounded helpers.**
- One lead session owns the plan, the implementation branch, task notes, merges and BUILD_STATUS. Helpers never commit to the implementation branch directly.
- Each helper gets one task slice, its own git worktree and branch, and a written brief: task ID, files it may change, the Done-when cases it must make pass, and the prohibitions below. Two helpers never write the same files at once.
- The lead reviews every helper diff against the task's Done-when block, reruns the named command and merges only passing work.
- If Superpowers is natively active in the lead harness, use `subagent-driven-development` and `using-git-worktrees` for this loop. Otherwise follow the same steps by hand. Report which applies; never claim plugin execution that did not happen.

**Assignment by risk.**

| Work | Who writes it | Review |
|---|---|---|
| M1-01 store/CAS/IPC, M1-02 private runtime/cost gate/DPAPI, M1-03 confinement, M1-05 publication, M2 recovery fencing, all of M6 | The lead (strongest available model) | A second reviewer from a different model family checks the diff against Done-when and CONTRACTS |
| Fixtures, test scaffolding from named Done-when cases, UI components, docs, read-only investigation and schema/API lookups | Cheaper helpers | Lead review before merge |

Never call a development helper "Luna" or "Sol" in commits, notes or code. Those names belong to the product's worker roles.

**Prohibitions in every helper brief.**
- No live model runs for the product, no provider sign-in, no OAuth, no Classroom access and no school writes. Live steps belong to the lead, with the owner present when a gate requires it.
- Never touch the app's runtime profile, private evidence or the product's isolated OpenCode data.
- Never commit credentials, private school data or runtime data.

**OpenCode as a development helper (cost safety).**
- On this machine the implicit OpenCode default model is **paid** (OpenRouter), and the shared background service ignores per-call environment, including the launcher's `OPENCODE_CONFIG`.
- Always run development OpenCode with `--standalone` and an explicit `--model`; never rely on the default. The developer launcher accepts extra arguments after `opencode`.
- Use a route listed as free at **every** cost tier. On 2026-10-28 the catalog listed `opencode/deepseek-v4.1-flash-free` and `opencode/mimo-v2.6-flash-free` as free. `openrouter/deepseek/deepseek-v4.1-flash-1017` and the other non-`-free` DeepSeek Flash routes are **paid**. Recheck the catalog before use, because free status changes.
- Free providers may retain or train on prompts. Sending repository code to them is the owner's choice. Real coursework is never sent through development tooling.

**Session boundaries.** The repository is the handoff; no chat transcript is needed.
- **Stop** the session when any of these happens: a task's Done-when is met and committed; context is heavy (roughly two-thirds used) or the session starts losing detail; a step needs the owner (release, account, payment, OAuth, test course, scope decision); or BLOCKER_PROTOCOL applies.
- **Before stopping:**
  1. Commit or explicitly stash all work. Never leave uncommitted changes as the only record.
  2. Update `docs/implementation/tasks/<task-id>.md` with the last verified checkpoint (commit SHA and evidence), what is in progress, the exact next step and open questions.
  3. Update BUILD_STATUS only for verified behavior.
  4. Push the implementation branch.
  5. End with a short handoff message: branch, head SHA, task ID, checkpoint, next step, blockers and anything waiting on the owner.
- A fresh session starts from the Resume Prompt below. It trusts committed evidence, not the previous session's claims.

## Implementer Start Prompt

```text
You are the coding implementer for Academic Agent, not the plan reviewer.
Repository: https://github.com/Hendrizzzz/academic-agent
Plan branch: codex/implementation-planning
Released plan commit: <full SHA named in the owner's release>
Owner release text: <paste the owner's explicit release, naming that SHA>
Implementation branch: <new branch created from the released commit>
Last implementation checkpoint: <commit/task/evidence, or "none">

Before anything else, confirm the owner release names the commit you check out.
If there is no release, stop: preserve the plan and ask the owner. This prompt
is not a release.

Read root AGENTS.md; load academic-agent-development (native or file fallback);
report honestly whether official Superpowers is natively active, and keep it out
of the student runtime. Read docs/implementation/IMPLEMENTER_HANDOFF.md,
MASTER_PLAN.md, CONTRACTS.md, BASELINE.md, BLOCKER_PROTOCOL.md, TRACEABILITY.md,
then MILESTONES/01-free-artifact-and-recovery.md. Read DECISIONS, the cited
PRD/SDD/TDD sections and Issue #1. Do not restart product discovery.

Start at M1-01 (or the later task named by a verified checkpoint) and follow the
IMPLEMENTER_HANDOFF first-session sequence. Commit a task note before coding.
Use node --test for engine tests and erasable TypeScript only; M1-06 validates
Playwright Electron E2E. Respect the M1 ownership split (M1-01 engine IPC/CAS,
M1-02 private OpenCode runtime + DPAPI helper, M1-06 Electron attach/supervision).

Build the M1 proof through M1-07: private isolated OpenCode runtime; every
config-surface key set; catalog closure proven without inference; first live
run only under closure or a NO_CHARGE_CAPABILITY account; a real free model
writes CandidateContent for the synthetic packet; editable DOCX rendered and
checked under Readiness Policy v1; durable restart and attempt fencing; a real
desktop preview; no paid route and no school-write capability. Then follow the
dependency gates through M2–M6.

Satisfy each task's Done-when block (named tests, command, evidence). Resolve
ordinary engineering issues yourself; preserve user edits and existing work;
keep BUILD_STATUS honest; label live/mock/LIVE_BLOCKED. Never use paid fallback,
prohibited consumer scraping, shared OpenCode service, copied global auth, or
unconfigured school writes. Unknown retention/training terms block real
coursework. Escalate significant blockers with BLOCKER_PROTOCOL's prompt,
continue safe independent work and resume from the last verified checkpoint.

Your first commit on the implementation branch records the owner release in the
IMPLEMENTER_HANDOFF release table (documentation only). You are the lead: follow
"Development orchestration and session protocol" for helpers, OpenCode cost
safety and stopping. Stop at a committed task boundary, heavy context or an
owner-gated step, and end with the handoff message that section defines.
```

The owner fills in the release placeholders. Change the checkpoint line only to reflect genuinely verified work.

## Resume Prompt (every later session)

```text
You are continuing as the lead implementer of Academic Agent.
Repository: https://github.com/Hendrizzzz/academic-agent
Released plan commit: <full SHA from the release table>
Implementation branch: <branch>
Previous session handoff: <paste the previous session's handoff message, or "none">

Check out the implementation branch and pull. Inspect git status and the log.
Read root AGENTS.md and load academic-agent-development (native or file
fallback). Read docs/implementation/IMPLEMENTER_HANDOFF.md (including the
orchestration and session protocol), docs/BUILD_STATUS.md and the current
docs/implementation/tasks/<task-id>.md. Read the plan files, milestone and
specs only as the current task needs them.

Trust committed evidence over the handoff text: verify the last checkpoint by
rerunning its Done-when command before building on it. Resolve any pending
publication journal or uncertain remote mutation first. Then continue the next
step in the task note, following the same rules, prohibitions and stopping
protocol as the Implementer Start Prompt.
```
