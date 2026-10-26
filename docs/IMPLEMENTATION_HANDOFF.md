# Implementation Handoff — Start Building the Academic Agent

**State:** Research completed as reports; product requirements reconciled; **application implementation has not been performed in this repository by this document change**. This is the **coding-agent entry point**, not a prompt to resume the 316-task research operation.

## Read enough context, not everything automatically

- **Entry point:** `AGENTS.md`, `docs/DECISIONS.md`, the assigned implementation task and actual code.
- **For initial architecture/first complete vertical slice**, read the relevant PRD, SDD, TDD and sanitized Classroom findings; broad context is appropriate for broad decisions.
- **For later focused work**, read only the relevant spec sections and source files. Never automatically load the full 316-report research archive, all historical chats or the raw private Classroom reconnaissance. Consult selected research only if it answers a live technical question.
- Share durable handoffs as real files/commits and concise status, not repeated giant prompt attachments. ChatGPT Projects and an extra retrieval service are optional, not dependencies.

## Mission

**Build an actual, beautiful Windows-first personal autonomous academic agent, using the best practical implementation choices.** It discovers assignment requirements; selects *currently available OpenCode free models*; independently prepares, verifies and saves editable academic work locally; persists project memory so a fresh worker can resume; and provides simple review/revision/control in a premium desktop UI. Codex can be added as a second optional worker. Classroom sources are READ-ONLY; the app has **no auto-attach/turn-in/submit path**. Never spend additional money.

**Do not build only a prototype dashboard, another chat UI or an elaborate generic agent framework.** Use the preferred Electron/React/TypeScript + separately running local Node agent + SQLite/local-folder approach as a starting point, but you may improve engineering details and even key technology choices with a short documented rationale when genuinely advantageous.

## First end-to-end implementation assignment

Deliver **one honest working vertical slice** before adding dozens of peripheral features:

1. Initialize the actual app with a usable desktop window, controllable background execution and a local work/project directory.
2. Connect to the installed OpenCode CLI; refresh/discover configured models; verify the route is free for both input/output and applicable usage dimensions; select an eligible actual model **explicitly**. Provide a visible model/provider-status surface. Never use paid default/fallback.
3. Let the student select/import an authorized/sanitized coursework instruction packet, or ingest one real read-only accessible Classroom item if the school account works. Extract source-linked requirements and create a job.
4. Have OpenCode **actually perform the substantive task**, e.g. research and write a report/DOCX from the requirements using an approved free model. Use real file-generation tools, not mocked completed outputs; verify the produced file at least structurally and render it where reasonable.
5. Show the actual document/project result in a polished Today/Folio experience. Make "open file," "request revision," and "pause/resume" usable, not decorative. Keep status truthful (LOCAL READY, not submitted).
6. Kill and restart the worker, then demonstrate persisted state and continued progress. Simulate model unavailable/missing and prove alternate eligible free model or WAITING_MODEL without erasing work.
7. Show that Classroom remains unchanged: no mutation scopes, submit controls, or worker school-browser access. Verify no paid inference path was selected.

This is the **first useful milestone, not the ceiling**. Then expand source coverage to Stream/PDF/linked documents across all authorized courses, changes, multi-month projects, PPTX/XLSX/code/image handling, more polished previews and optional Codex worker routing.

## Engineer's discretion

Choose library versions, exact process arrangement, schema, CSS framework, persistence and retry details, code organization, model catalog integration, generator toolchain, and efficient implementation sequence based on the current project environment. Favor simplicity, runtime correctness and clean UX. No requirement for a blanket no-build comparison or research process.

Do not replace OpenCode-free-only with Codex-dependent execution. Don't hardcode today's OpenCode model IDs. Don't treat the word "Free" as billing verification. If free models are unavailable in the actual environment, **implement and test the admission/fallback path** and document the precise blocker rather than claim an end-to-end live model test passed.

## Completion report when the first slice exists

State: what actually runs, how to launch it, what source access/AI accounts were verified, an example real saved artifact, which checks actually passed, any blockers and the next small working improvement. No future-tense claims about unimplemented features or fake screenshots. Keep the student experience central.

## Final implementation refinements

1. **Agent intelligence:** Prefer native OpenCode primary agent, subagents, tools, permissions and compaction instead of duplicating a general agent engine. The academic app owns durable source/project context, credential boundaries, user workflow, files and verification. Use another orchestration component only if actual integration needs it.
2. **Entire-session free-only accounting:** inspect installed OpenCode version and effective merged configuration. Verify **main, inherited/overridden subagents, small/helper/maintenance/compaction and fallback** model routes. Never assume an explicitly free main model makes every internal call free.
3. **Quality:** Review substantive rubric criteria, source/citation truth, calculations, code tests and rendered visual/readability where appropriate. Let the lead spend more model effort if it genuinely improves quality.
4. **Learning:** Remember genuine student corrections, course-specific instructor feedback and current project decisions in a light sourced, reversible student/course/project structure.
5. **UX:** Calm Today/Folio/Needs you, but always make Upcoming/Next 7 days accessible.
6. **Decision boundaries:** Product and observable SDD contracts are binding; library/config/process/model decisions can change as implementers discover better ways. Fix problems, refine tests and keep going. No new research tournament or architecture-freeze ceremony.


## Historic research ownership

The historical **separate research repository** contains `manifest.csv`, `research/ACTIVE_MANIFEST.csv` and `LUNA_HANDOFF.md`; those are archived research/operator artifacts, NOT this application's implementation backlog or coding-agent instructions.

## Intelligent work allocation and context — owner-approved

Do not interpret "efficient usage" as "minimal AI." Build an **agentic lead** that reasons about each assignment and chooses an appropriate effort level, source context and permitted helper workers. Small tasks may use deterministic tools, a low-usage agent or a single OpenCode free model. Demanding tasks may justify a stronger eligible free model, richer project/rubric context, multiple independent subtasks and additional verification. **The agent chooses the strategy; the backend provides process execution, checkpoints, measurement and hard cost/permission enforcement.**

- Give workers **enough relevant context** for quality: exact instructions, full rubric where necessary, relevant source revisions, saved project decisions, existing artifacts and pointers to files. Do not arbitrarily truncate essential material. Don't resend irrelevant full course histories or old agent transcripts if a checkpoint or relevant file reference suffices.
- **Favor outcome/quality per unit of usage**, especially with Codex. Avoid repeated expensive generation on unchanged sources, unnecessary multi-agent debates and redundant reviews. Do not forbid useful parallel subtasks, rechecks or extended thinking merely to hit an arbitrary call limit. Stop when the required output is genuinely good enough or more work has no clear marginal value.
- **OpenCode free models must be capable of the full workflow**; choose among currently eligible models intelligently and recover when one disappears. The optional Codex worker may assist when enabled and strategically justified; don't require Codex and don't assume its remaining quota can be precisely measured. Never silently fall back to paid routes.
- **Luna-like low-usage execution** can be reused for suitable mechanical work only if actually accessible by a supported authorized workflow. It is not a guaranteed machine-callable service just because existing Luna operator prompts work in chats.
- Keep the architecture lean: the first slice needs direct OpenCode CLI, saved state, a simple planner/worker interface and the basic quality checks. No mandated OmniRoute/9Router, model gateway, standing swarm, vector context server or elaborate optimizer. Add a specialist component only when it solves an observed need.
- **Coding implementer context:** repository instructions plus the actual assigned change, relevant source code and the current build state. Longer context is welcome when justified; mechanical orchestration need only route tasks and preserve results, not micromanage engineering reasoning.

**Operational examples:** New unchanged Classroom poll → deterministic check; new hidden Stream instruction → AI requirement interpretation; difficult semester presentation → rich rubric/files, suitable free-model work, optional extra critic/worker, Codex if enabled and beneficial; uncertain source → source recheck; no suitable free model → preserve checkpoint and wait.
