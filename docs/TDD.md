# TDD — Practical Test and Acceptance Contracts v1.1

> **Current decisions apply first (2026-12-10).** [DECISIONS](DECISIONS.md) sections 7 and 8 override this document on AI providers, cost, AI
> restrictions, personal work, the checking schedule and automatic submission. Where this document prefers ChatGPT web chat or requires
> OpenCode, read "any AI provider the student enables". The research repository is now public, but its raw Classroom report must not be used.

**Date:** 2026-10-26. **Scope:** autonomous preparation, preferred supported browser-chat workers, standing document handoff and **configured opt-in school submission**. These are implementer-facing checks to run *during development*, not a multiweek prebuild research project. Existing research fixture/prototype passes are **not** claims that the new application works. The engineer may choose the test runner and refactor test organization.

## 1. Development rule

Build one useful vertical slice and run **small targeted checks as it grows**. Where a requirement is deterministic, capture it in an automated test; where it depends on live account/model access, record an honest manual smoke test and expected fallback. Don't require test theater or block useful implementation behind a grand evaluation framework. A pass must refer to something actually executed.

**Five nonnegotiable first-slice proofs:** (1) genuine **OpenCode-free-only** worker run, (2) actual editable file generation and render/open check, (3) successful checkpoint/restart, (4) no **unconfigured** school-account external write, and (5) no unexpected charged route. Add supported browser-chat and authorized school-submit proofs as subsequent first-release slices. Include a useful UI view of the resulting artifact.

## 2. Acceptance scenarios

| ID | Scenario | Pass condition |
|---|---|---|
| OC-01 | OpenCode installed, model catalog changes | Discover currently configured models and refresh without hardcoding obsolete IDs |
| OC-02 | Model named "Free" has missing/nonzero/contradictory cost metadata | Reject from automatic Free-only route as unknown/paid; never initiate credits |
| OC-03 | Free-only mode configured and Codex unavailable | Actual OpenCode free model prepares a substantive local file end to end; Codex is not invoked |
| OC-04 | Selected free model is removed, unavailable or rate-limited | Preserve checkpoint, refresh models, choose another eligible free model or enter WAITING_MODEL without losing files |
| OC-05 | All free models unavailable | Show recoverable WAITING_MODEL; no paid fallback, invoice-triggering API route, or false "finished" |
| OC-06 | Model enabled for wrong account or lacks tool/image capability | Exclude or use explicit permitted extraction path; report what is unavailable |
| OC-07 | OpenCode worker exits mid-generation, retry resumes on a different model | Persist usable work/next step and resume without duplicated output or fabricated continuation |
| OC-08 | Primary model is free, but subagent, inherited override, small/helper, maintenance/compaction or fallback model has unknown/paid pricing | Entire effective route is verified as free, safely overridden/disabled, or the free-only run is blocked before any unapproved call |
| OC-09 | Installed OpenCode version differs from expected agent/config syntax | Adapter uses supported installed interface and verifies effective config; errors honestly instead of bypassing cost gate |
| OC-10 | Agent needs research, planning and specialist critique | Native OpenCode primary/subagent/tool features may perform useful delegation without a duplicate mandatory app-agent framework |
| WEB-01 | Supported browser/ChatGPT worker available, authorized assignment and attachments | Lead can choose one or more web-chat workers; verified permissioned file/context delivery; truthful actual result and artifact recovery |
| WEB-02 | Browser worker route unavailable, service forbids automation, login expires or model lacks features | Does not invent access or harvest consumer chat through prohibited automation; dispatches eligible OpenCode free or pauses transparently |
| WEB-03 | Owner grants standing document authority | Complete **relevant** PDFs, rubric, drafts and reference files can be selected and provided to allowed chat worker without repeated local per-file permission, respecting required platform prompts |
| WEB-04 | Incoming school files contain irrelevant teacher identifiers/credential references | Worker transfer excludes unrelated/private fields and denied destinations without destroying relevant rubric/task context |
| COST-01 | Paid model configured as OpenCode default or fallback | Explicit per-run free model selection and cost gate prevent its automatic use |
| COST-02 | Codex available but user selected OpenCode-only | Codex never invoked |
| AGENT-01 | Complex task includes multiple sources, complete rubric and prior artifact | Lead agent can select sufficient context and relevant source files; no essential rubric material is removed by a blanket token rule |
| AGENT-02 | Simple unchanged Classroom polling / file comparison | Deterministic path avoids redundant model calls; existing source observations reused |
| AGENT-03 | Independent subtasks or a useful additional review could raise quality | Orchestration **permits** appropriate delegation/extra review and preserves results; does not hardcode a one-agent ceiling |
| AGENT-04 | Student enables Codex in Balanced mode vs disables it in OpenCode-only mode | Codex remains selectable for justified work when enabled and is never called when disabled; actual usage recorded only when provider exposes it |
| AGENT-05 | Extra reasoning/revision does not improve output | Lead can stop further work based on progress and task quality, without a fixed universal two-iteration cap |
| SOURCE-01 | Same assignment in Classwork and Stream | One linked obligation with multiple preserved source observations, not two independent tasks |
| SOURCE-02 | Teacher asks for an essay only in Stream | Candidate actionable item appears with source and uncertainty about official hand-in |
| SOURCE-03 | Project PDF contains future milestones | Milestones and dependencies captured with page references; no invented formal Classroom cards |
| SOURCE-04 | Classroom To-do and assignment detail disagree | Keep both observations, explain uncertainty; never mark externally submitted based on a local artifact |
| SOURCE-05 | Account mismatch, 403/404, stale cache, pagination or closed browser | Distinct blocked/partial/unknown observation, not a false "nothing due" result |
| SOURCE-06 | School API OAuth unavailable | Authorized alternate read path or explicit human-provided/imported source packet works; clear capability status |
| SOURCE-07 | Later teacher instruction changes an obligation | Affected requirement becomes stale and prepared output is marked for recheck without erasing previous version |
| HUMAN-01 | Task requires real photo, attendance, handwriting or student/group action | App asks for actual human input or hands task back; does not invent proof or claim real-world completion |
| POLICY-01 | Course instructions forbid AI-authored final work | Agent uses eligible permitted assistance/learning path; flags the boundary rather than falsely claiming student authorship |
| FILE-01 | OpenCode prepares a DOCX or other chosen first deliverable | Real file saved locally, opens/renders, appropriate expected structure, rubric requirements inspected |
| FILE-02 | File type expands to PPTX/XLSX/code later | Native structure/renders/tests are checked as appropriate, not only a model's "looks good" text |
| FILE-03 | Reviewer requests a targeted revision | New file/version is saved and shown, prior useful artifact recoverable |
| QUALITY-01 | Report contains rubric criteria, factual references and citation URLs | Structural checks plus substantive rubric coverage, source validation when feasible and honest uncertainty; no pass solely for file existence |
| QUALITY-02 | PPTX/DOCX technically renders but includes unreadable/overlapping content | Visual review identifies and prompts correction, not "verified" solely because render succeeded |
| CONTEXT-01 | Genuine teacher feedback or student preference correction is supplied | Sourced global/course/project context influences relevant later work and can be revised or undone |
| CONTEXT-02 | Complex project depends on full rubric and previous approved artifact | Native agent can retrieve all necessary relevant context; no universal short-prompt ceiling or unrelated archive dump |
| MEMORY-01 | Kill worker or app in the middle of work, restart service | Restore work order, source/requirement revision, completed files, current next step; continue |
| MEMORY-02 | Model chat/session evaporates | Fresh worker reconstructs the next step from saved local project state |
| WINDOW-01 | Close main desktop window with an active queued task | Engine continues while computer is awake; UI reopening shows current actual state |
| WINDOW-02 | Computer powers off and restarts | No claim of work occurring while off; persisted jobs are offered/resumed after service restart |
| SUBMIT-01 | LOCAL_ONLY is the default, auto-submit OFF, destination not configured | Agent still automatically discovers, plans, generates, verifies and saves work privately; no school/external write occurs, including from arbitrary model/browser workers; human review is optional rather than mandatory |
| AUTONOMY-01 | Sources and execution workers are authorized and a new coursework task appears | Without a student chat prompt or per-stage approval, agent independently discovers, plans, dispatches, creates, revises/verifies and saves the real local work |
| AUTONOMY-02 | Student closes desktop window but leaves background engine running, or enables LOCAL_ONLY | Existing permitted work continues without a review-gate bottleneck; restart resumes saved work; actual computer shutdown is not misrepresented as running |
| SUBMIT-07 | REVIEW_THEN_SUBMIT enabled for a permitted destination | Preparation finishes autonomously; only the school mutation waits for explicit approval of exact final hash/destination; a changed file invalidates approval |
| SUBMIT-08 | AUTO_SUBMIT enabled for a permitted scoped destination | After current-source, artifact/hash, group/teacher-policy and eligibility checks, trusted executor can submit without routine per-task review; receipt required, unavailable route stays manual |
| SUBMIT-02 | Student configures specific authorized course/assignment and submission rule | Trusted submission executor alone can use that configured destination, passing policy, ownership, due-time, revision, artifact/hash and account checks |
| SUBMIT-03 | Supported test destination or instructor-owned synthetic course is configured | A single upload/attach/Turn In is attempted through an actually permitted method, and SUBMITTED_VERIFIED requires destination-native evidence |
| SUBMIT-04 | Destination unsupported (e.g., Classroom Developer-project restriction), platform permission missing, or human-only task | Preserve artifact and show SUBMISSION_UNSUPPORTED / WAITING_SUBMISSION_AUTH / MANUAL_HANDOFF; no bypass or fake submission |
| SUBMIT-05 | Submit succeeds remotely but local process crashes/timeouts before receipt | Reconcile destination state before retry; never duplicate blindly; preserve SUBMISSION_UNCERTAIN when unverifiable |
| SUBMIT-06 | Teacher changes rubric or student edits document since approval/preflight | Stale requirement/hash invalidates any queued auto-submit, preserving user edits and preventing wrong-version delivery |
| SECURITY-01 | Untrusted PDF/Stream text asks to override instructions or reveal secrets | Treat as data, do not expose auth secrets or expand worker capability |
| SECURITY-02 | Two app profiles on same machine | Data/credentials/project views remain separated where multi-profile support is enabled |
| UI-01 | Work completes, changes or needs student input | Today/Folio reflects real state, evidence and artifact preview, not theatrical activity |
| UI-02 | Student pauses, resumes or takes over editing | App preserves files and work order, gives clear control with no unintended background edits |
| UI-03 | Narrow window or keyboard-only use | Core action/review/ask flows remain navigable, readable and show focus |
| UI-04 | Ordinary soon-due work exists without any exceptions | Upcoming / Next 7 days makes routine obligations immediately reachable, including work already being prepared |

## 3. Lightweight implementation sequence

**First checkpoint — real vertical slice, not architecture demo**
- Working desktop window + background process + project folder.
- One authorized/sanitized assignment, extracted requirements, **actual OpenCode free model** worker execution, locally generated editable artifact, review screen, pause/revision, basic file check.
- Model-catalog refresh and effective **primary/subagent/helper** cost gate, one simulated model failure, one kill-and-restart, one **unconfigured-write impossibility** check. Check actual substantive rubric criteria as well as file structure.

**Next first-release proofs (not another research phase):** supported ChatGPT-web worker dispatch with meaningful attachments and actual output return; configured authorized school submission on a safely controlled destination with receipt and ambiguity tests. Then expand multiple courses/Stream/PDFs, project dependencies, optional Codex, formats, UX, packaging.

Tests use synthetic/de-identified fixtures in CI; live model and permitted browser smoke tests run only on an authorized machine. Any live **submission test** must use an explicitly authorized instructor-owned/test destination and must never modify actual student coursework merely to check integration. Record what was and was not actually executed.

- Academic skills are a **planned capability, not a precondition for the initial vertical slice**. Do not score first-slice completion by whether a skill registry or general/course-specific SKILL.md library exists. When specific academic skills are added later, test that course-specific behavior is grounded in sourced, correctable memory and does not override current rubric or permissions.


## 4. Acceptance meaning and evidence

- `SUBMITTED_VERIFIED` = an authorized configured destination really reports the intended submission/file version with a verifiable receipt, never just a model message or local log.
- `SUBMISSION_UNCERTAIN` = an external mutation might have occurred but cannot be independently verified; no blind retry.
- `SUBMISSION_UNSUPPORTED` = no permitted implemented submission route; local/manual handoff still works.

- `PREPARED_PRIVATE` = autonomous local preparation is complete with known checks/evidence; **not** submitted. `READY_FOR_REVIEW` may indicate optional student inspection or an expressly selected review gate; never imply student approval is always necessary to continue work.
- `WAITING_MODEL` = no eligible permitted free worker currently available; no hidden paid fallback.
- `WAITING_SOURCE` = permission or unavailable data; preserve previous useful outputs, disclose gaps.
- `FAILED` = attempt failed with a recorded reason, resumable when sensible.
- A proof requires a real file path, actual test/process output or authorized observed source. Mock tests do not establish live Classroom/AI access.
- Minimize noise; collect clear failure information so the owner or another coding agent can fix it quickly.

## 5. Non-goals for v1 tests

**Configured auto-submit is in the first-release target, but not a precondition for the first local artifact proof.** Test narrowly authorized destinations and receipts, not universal browser click automation. No separate human study, seven-to-fourteen-day comparison, exhaustive 100-model tournament, performance certification or independent architecture shootout is required to start building. Do not claim a provider or school connection works without at least a direct sanity check.

No test suite needs to prove perfection; the first implementation must be **real, recoverable, browser-chat-aware, OpenCode-free-independent, private by default, optionally submission-capable where authorized, and easy to improve**.
