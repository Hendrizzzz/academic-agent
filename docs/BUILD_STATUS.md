# Implementation status

**Status:** Repository starter prepared. **No runnable academic agent implemented yet.**

| Capability | Actual verified state | Next proof |
|---|---|---|
| Electron desktop UI | Not implemented | Launch window with actual Today/Folio data |
| Persistent local background agent | Not implemented | Job survives window closure and resumes on restart |
| Browser-chat workforce | Not implemented | Confirm supported Chrome/Brave/native browser harness, real permissioned document attachment and verified artifact/result return |
| Standing document handoff | Specified, not implemented | Give relevant rubrics/PDFs/prior files to eligible workers with no unnecessary approval loops |
| OpenCode free-model discovery | Not implemented | Fetch live configured model list; verify all effective routes are free |
| Autonomous assignment execution | Not implemented | Without per-task prompt or mandatory review, proactively discover/plan/create/check/save real work using an eligible execution route; independent OpenCode free-only proof |
| Classroom source access | Not verified on user's device | Authorized read-only Classwork + Stream + PDF source or explicit access blocker |
| Project memory and revision | Not implemented | Persist instructions/artifact/progress and resume after interruption |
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

- Added [implementation plan P1](implementation/MASTER_PLAN.md), six executable milestone plans, shared contracts, baseline/requirement mapping, blocker/resume protocol and independent-review/implementer prompts. **DRAFT — AWAITING INDEPENDENT REVIEW** by Claude Code Opus 5.5; no approval received and no application features implemented by this planning work.
- Inspected base `e38c603`, Issue #1 and the approved specifications. Node v24.19.0 and OpenCode v2.1.4 are installed; CLI help was inspected, but no model inference, browser worker, Classroom connection, renderer or submission was exercised.
- Ran `node tools/development/bootstrap-superpowers.mjs install` and `check`: 15 developer skill links are readable. Read pinned upstream entry/planning skills through the file fallback; native harness activation remains unverified.
- Ran `node --test tests/superpowers-bootstrap.test.mjs`: **3 passed, 1 failed**. The missing/wrong-link fixture fails at line 38 with Windows `EPERM` creating a symlink. This does not establish application test coverage. See [baseline evidence](implementation/BASELINE.md) for commands, limits and the owning implementation task.
- Next action: independently review the exact draft planning commit using [REVIEW_PACKET.md](implementation/REVIEW_PACKET.md). After actual approval, the separate implementer starts M1-01 and completes the real free-only artifact/desktop/recovery proof through M1-07.

## Developer Superpowers repository integration — 2026-10-27

- Pinned the **official** `obra/superpowers` v7.0.1 commit `2ce8aa15d05bd57213e6f746f953aafb7ded7a8b` as a developer-only Git submodule at `tools/development/obra-superpowers`; no upstream code was copied into student runtime.
- Added native skill-link activation/check command: `node tools/development/bootstrap-superpowers.mjs install` then `node tools/development/bootstrap-superpowers.mjs check`. Added an isolated OpenCode developer launcher: `node tools/development/bootstrap-superpowers.mjs opencode`.
- Added four fixture-based bootstrap tests in `tests/superpowers-bootstrap.test.mjs` (link/idempotency, conflict safety, link verification, OpenCode config). Run: `node --test tests/superpowers-bootstrap.test.mjs`.
- Verification limit: bootstrap logic was tested with local fixtures; **Windows plugin activation and real Codex/OpenCode skill invocation were not performed** here. The application itself is still not implemented.
