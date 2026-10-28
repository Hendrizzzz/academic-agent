# Implementer entry point

**Status: DRAFT — AWAITING INDEPENDENT REVIEW; P1.** No implementation release authorized by this document. Approved plan commit: **none**. Independent reviewer approval: **not received**. A separate coding implementer executes only after actual independent approval or explicit owner decision.

## Initialize and read

1. Open the authoritative application checkout and inspect branch/status. Preserve unrelated dirty work. Read root `AGENTS.md` and load `.agents/skills/academic-agent-development/SKILL.md` natively or by authorized file fallback.
2. Follow `docs/DEVELOPMENT_WORKFLOW.md` and `tools/development/README.md`; check initialized pinned submodule and actual harness skill availability. Existing root commands: `node tools/development/bootstrap-superpowers.mjs install`, then `check`. Use `rtk proxy` for those shell commands when root RTK instructions apply. Native plugin activation is distinct from readable files. Never use the developer launcher/config for coursework runtime.
3. Confirm actual approval evidence names the plan commit. Read this handoff, MASTER_PLAN, CONTRACTS, BASELINE, BLOCKER_PROTOCOL, TRACEABILITY and the assigned milestone. For M1 architecture read DECISIONS, relevant PRD/SDD/TDD and Issue #1; later focused tasks read cited sections and current code. No historical research dump is needed.
4. Initial task is **M1-01** in [M1](MILESTONES/01-free-artifact-and-recovery.md). Complete M1-01–07 for the first milestone: real OpenCode-free-only artifact, checks, durable restart and useful desktop. Do not stop after scaffolding.

## Task execution and evidence

IDs M1-01…M6-04 identify stable tasks. Prerequisites form the execution graph; task numbers alone are not permission to skip stated dependencies. Check boxes record work, never replace actual verification. All source paths in plans are proposed until created; update equivalent organization and references together. The shared interface names/semantics prevent drift across workers/sessions.

For each task, inspect current code, write a meaningful behavioral check where applicable, observe its failure, implement the smallest useful slice, run relevant tests and integration, record actual evidence, and make a focused commit. No application scripts existed at planning baseline: M1-01 must create/document them before using later proposed commands. Existing bootstrap suite had a Windows EPERM fixture failure; reproduce/resolve or report separately, never assume a green baseline.

Keep private runtime data outside Git. Commit only sanitized fixtures, useful tests/code and concise evidence summaries. Evidence identifies implementation commit, approved plan revision, environment, actual commands/exit results, artifact hashes, live/mock distinction and remaining limitations. Update BUILD_STATUS only for implemented verified behavior. Planned features and test mocks are never functional integration proof.

Before a commit inspect status/diff for credentials/private school data and unrelated changes. Stage explicit paths; run relevant checks; commit without rewriting unrelated history. Keep safety/cost gates and existing checks green, except clearly tracked pre-existing failures with exact scope. Do not squash/discard another implementer's checkpoint silently.

## Ordinary decisions and review

Choose compatible libraries, local organization, styles and minor implementation improvements independently. Keep supported installed-interface detection and actual Windows checks. Material changes to architecture, security/cost/egress boundaries, external actions, dependencies or acceptance require the scoped BLOCKER_PROTOCOL and appropriate re-review. Only owner authorization changes locked outcomes or grants new spending/permissions.

Each milestone exits only with its integrated evidence/negative cases. Record package/tool/config methods and next safe task; then proceed to satisfied downstream prerequisites. A missing live environment remains an explicit blocker with local/mock progress accurately labeled. Continue unrelated work; never lower acceptance or invent results to get past it.

On interruption, inspect Git status, BUILD_STATUS, task evidence and saved checkpoint before restarting. Resolve pending file publication and uncertain remote mutation first. Resume the next safe action, preserving human changes and valid artifacts. Context lives in the repository and runtime store, not this conversation or an old model chat.

## Implementer Start Prompt

```text
You are the coding implementer for Academic Agent, not the plan reviewer.
Repository: https://github.com/Hendrizzzz/academic-agent
Implementation branch: <branch based on approved plan>
Approved plan revision and commit: <revision, full SHA>
Actual independent approval or explicit owner decision: <link/text and scope>
Last implementation checkpoint: <commit/task/evidence, or none>

First verify that approval covers the plan you will execute. If no approval is
supplied, preserve the draft and request actual review; do not implement from
an unapproved draft. Do not treat this template as approval.

Read root AGENTS.md, load academic-agent-development (native or authorized file
fallback), verify developer-only Superpowers availability, and keep it out of
student runtime. Read docs/implementation/IMPLEMENTER_HANDOFF.md, MASTER_PLAN.md,
CONTRACTS.md, BASELINE.md, BLOCKER_PROTOCOL.md and TRACEABILITY.md. Start with
MILESTONES/01-free-artifact-and-recovery.md, M1-01, unless a recorded verified
checkpoint identifies a later task. Read DECISIONS and the cited PRD/SDD/TDD
sections, Issue #1 and actual code. Do not restart product discovery.

Build the first integrated M1 proof through M1-07: actual current verified free
OpenCode execution, substantive editable DOCX, rubric/render validation, durable
state/restart, desktop preview and enforced no-paid/no-school-write boundary.
Then follow dependency gates for autonomous continuity, sources, polished UI and
formats, supported browser workforce and independently configured submission.

Use task files/interfaces/checks, resolve ordinary engineering issues yourself,
preserve user edits and existing work, run actual tests and Windows/live checks
where authorized, and commit coherent verified increments. Keep BUILD_STATUS
honest, record sanitized evidence, distinguish live/mock/blocked and never use
paid fallback, prohibited consumer scraping or unconfigured school writes.
Escalate significant blockers with BLOCKER_PROTOCOL's complete evidence/prompt,
continue safe independent work and resume from the last verified checkpoint.
```

Before releasing this prompt for execution, replace approval placeholders with real evidence and adjust checkpoint/task only to genuinely verified work.
