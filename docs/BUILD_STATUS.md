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

**Developer workflow:** [Superpowers setup and coding practice](DEVELOPMENT_WORKFLOW.md) is documented for supported development harnesses. This does **not** confirm Superpowers is installed on the student's machine or that an app runtime exists. General/course-specific academic skills are planned, **not implemented**.


## Current implementation objective

Deliver **one actual assignment-to-verified-local-file flow** with OpenCode free-only mode, durable saved work and student review. Then prove supported ChatGPT web-chat delegation with authorized documents and configured school submission against a permitted test destination; don't claim a real school integration until tested. Do not stop at a pretty UI mockup or a synthetic-model demo.

## Updating this file

Change a status only when supported by a runnable command, artifact, test, or observed authorized integration. Record command/path, known limitations and next useful step. Be brief. This is a continuity note, not a bureaucratic progress system.

**Research source:** [Private academic-agent-research](https://github.com/Hendrizzzz/academic-agent-research) (historical evidence; not the active build).
