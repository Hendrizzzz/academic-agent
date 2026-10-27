# Implementation Handoff — Start Building the Academic Agent

**State:** Research completed as reports; product requirements reconciled; **application implementation has not been performed in this repository by this document change**. This is the **coding-agent entry point**, not a prompt to resume the 316-task research operation.

## Read enough context, not everything automatically

- **Entry point:** `AGENTS.md`, `docs/DECISIONS.md`, the assigned implementation task and actual code.
- **For initial architecture/first complete vertical slice**, read the relevant PRD, SDD, TDD and sanitized Classroom findings; broad context is appropriate for broad decisions.
- **For later focused work**, read only the relevant spec sections and source files. Never automatically load the full 316-report research archive, all historical chats or the raw private Classroom reconnaissance. Consult selected research only if it answers a live technical question.
- Share durable handoffs as real files/commits and concise status, not repeated giant prompt attachments. ChatGPT Projects and an extra retrieval service are optional, not dependencies.

**Coding-session entry:** Load the repository-local [`academic-agent-development`](../.agents/skills/academic-agent-development/SKILL.md) skill through native Codex/OpenCode skill discovery (or read the file if unavailable). Verify official Superpowers installation separately in the development harness; never confuse that plugin with the planned student-facing academic skill layer. Do not redo already approved product decisions.


## Mission

**Build an actual, beautiful Windows-first, proactive autonomous academic agent that works without the student supervising or individually prompting routine coursework.** An intelligent lead **prefers supported ChatGPT web-chat workers**, with Sol-like planning and Luna-like Chrome/Brave/native browser operators as a starting pattern; it can dynamically choose free OpenCode, optional enabled Codex or combinations. It must **independently run current OpenCode free models** end-to-end, prepare and verify genuine editable local files, give permitted chat workers necessary complete task documents, preserve durable project state and provide calm review/revision UI. **Private preparation is default; opt-in configured school submission is a first-release product capability** through a separately authorized executor and verified receipts. Never add spending or pretend unsupported browser features work.

**Do not build only a prototype dashboard, another chat UI or an elaborate generic agent framework.** Use the preferred Electron/React/TypeScript + separately running local Node agent + SQLite/local-folder approach as a starting point, but you may improve engineering details and even key technology choices with a short documented rationale when genuinely advantageous.

## Explicit autonomy boundary

The agent must independently discover assigned work, reason/plan, delegate, prepare, verify, improve, save and resume work once authorized sources and worker tools are configured. Don't replace it with a reactive chat assistant, approval-per-step workflow, or compulsory review queue. **Submission controls are distinct:** `LOCAL_ONLY` (default, auto-submit OFF; optional student review/manual submission), `REVIEW_THEN_SUBMIT` (agent completes work, trusted school write waits for file/destination-specific approval), and `AUTO_SUBMIT` (scoped preauthorized eligible school write without routine per-task approval, with verified destination receipt). Require student input only for genuine personal/human-only work, missing authorization, unavailable tools, or a deliberately configured review gate.



## First end-to-end implementation assignment

Deliver **one honest working vertical slice** before adding dozens of peripheral features:

1. Initialize the actual app with a usable desktop window, controllable background execution and a local work/project directory.
2. Connect to the installed OpenCode CLI; refresh/discover configured models; verify the route is free for both input/output and applicable usage dimensions; select an eligible actual model **explicitly**. Provide a visible model/provider-status surface. Never use paid default/fallback.
3. Let the student select/import an authorized/sanitized coursework instruction packet, or ingest one real read-only accessible Classroom item if the school account works. Extract source-linked requirements and create a job.
4. Have OpenCode **actually perform the substantive task**, e.g. research and write a report/DOCX from the requirements using an approved free model. Use real file-generation tools, not mocked completed outputs; verify the produced file at least structurally and render it where reasonable.
5. Show the actual document/project result in a polished Today/Folio experience. Make "open file," "request revision," and "pause/resume" usable, not decorative. Keep status truthful (LOCAL READY, not submitted).
6. Kill and restart the worker, then demonstrate persisted state and continued progress. Simulate model unavailable/missing and prove alternate eligible free model or WAITING_MODEL without erasing work.
7. Show that **unconfigured** Classroom writes are impossible and free-only execution cannot silently bill. Separately prototype configured school-submit preflight/receipt with a permitted test target or synthetic destination, without modifying real coursework.

This is the **first useful milestone, not the ceiling**. Immediately pursue a supported real **ChatGPT web-chat document dispatch/result-return proof** and a genuinely authorized **configured school submission proof** with destination verification, neither allowed to break the independently complete OpenCode-free-only path. Then expand course/Stream/PDF coverage, long-term projects, output types, UI and optional Codex routing.

## Engineer's discretion

Choose library versions, exact process arrangement, schema, CSS framework, persistence and retry details, code organization, model catalog integration, generator toolchain, and efficient implementation sequence based on the current project environment. Favor simplicity, runtime correctness and clean UX. No requirement for a blanket no-build comparison or research process.

Do not replace OpenCode-free-only with Codex-dependent execution. Don't hardcode today's OpenCode model IDs. Don't treat the word "Free" as billing verification. If free models are unavailable in the actual environment, **implement and test the admission/fallback path** and document the precise blocker rather than claim an end-to-end live model test passed.

## Completion report when the first slice exists

State: what actually runs, how to launch it, what source access/AI accounts were verified, an example real saved artifact, which checks actually passed, any blockers and the next small working improvement. No future-tense claims about unimplemented features or fake screenshots. Keep the student experience central.

## Final implementation refinements

1. **Agent intelligence:** Prefer a capable lead dynamically orchestrating supported ChatGPT web workers (Sol-like lead, Luna-like browser operators) and/or native OpenCode primary agents/subagents/tools, optional Codex; don't build duplicate generic planning engines. The academic app owns durable source/project context, credential boundaries, user workflow, files and verification. Use another orchestration component only if actual integration needs it.
2. **Entire-session free-only accounting:** inspect installed OpenCode version and effective merged configuration. Verify **main, inherited/overridden subagents, small/helper/maintenance/compaction and fallback** model routes. Never assume an explicitly free main model makes every internal call free.
3. **Quality:** Review substantive rubric criteria, source/citation truth, calculations, code tests and rendered visual/readability where appropriate. Let the lead spend more model effort if it genuinely improves quality.
4. **Learning:** Remember genuine student corrections, course-specific instructor feedback and current project decisions in a light sourced, reversible student/course/project structure.
5. **UX:** Calm Today/Folio/Needs you, but always make Upcoming/Next 7 days accessible.
6. **Decision boundaries:** Browser-chat preference, standing permissioned file handoff, OpenCode-free-only independence and configured first-release submission are now product requirements; library/config/process/model/browser harness choices can change as implementers discover better ways. Fix problems, refine tests and keep going. No new research tournament or architecture-freeze ceremony.


### Owner's standing document and submission authority — 2026-10-26

Do not create an approval ritual for every rubric/PDF/draft/attachment. The owner authorizes delivering complete **task-relevant** files to permitted AI workers where the school/provider rules allow the transmission and the platform permits it; protect unrelated classes and credentials. The browser-chat worker path must use supported interfaces, not unapproved consumer website harvesting. When no AI use policy is stated, prepare full private drafts normally; an explicit teacher prohibition still limits permitted assistance.

Automatic submission is **optional, explicitly configured and part of the first-release scope**, not a default right of any agent: verify exact account/course/assignment and the final artifact hash/current requirements, ensure user/group/policy permission, and obtain destination-native receipts. Where APIs/browser controls cannot legally or technically submit, keep manual handoff with honest status. No unattended arbitrary social/email posting.

### Academic skills: future product capability

Document and eventually build general academic skills and course-specific skills informed by sourced, editable student/course/project memory. They should improve research, writing, presentations, spreadsheets, coding and course-specific rubric alignment as actual work demonstrates patterns. **Do not implement the skill registry or many academic SKILL.md files before the first real working workflow.** This is distinct from the coding team's optional **Superpowers development plugin**.


## Historic research ownership

The historical **separate research repository** contains `manifest.csv`, `research/ACTIVE_MANIFEST.csv` and `LUNA_HANDOFF.md`; those are archived research/operator artifacts, NOT this application's implementation backlog or coding-agent instructions.

## Intelligent work allocation and context — owner-approved

Do not interpret "efficient usage" as "minimal AI." Build an **agentic lead** that reasons about each assignment and chooses an appropriate effort level, source context and permitted helper workers. Small tasks may use deterministic tools, a low-usage agent or a single OpenCode free model. Demanding tasks may justify a stronger eligible free model, richer project/rubric context, multiple independent subtasks and additional verification. **The agent chooses the strategy; the backend provides process execution, checkpoints, measurement and hard cost/permission enforcement.**

- Give workers **enough relevant context** for quality: exact instructions, full rubric where necessary, relevant source revisions, saved project decisions, existing artifacts and pointers to files. Do not arbitrarily truncate essential material. Don't resend irrelevant full course histories or old agent transcripts if a checkpoint or relevant file reference suffices.
- **Favor outcome/quality per unit of usage**, especially with Codex. Avoid repeated expensive generation on unchanged sources, unnecessary multi-agent debates and redundant reviews. Do not forbid useful parallel subtasks, rechecks or extended thinking merely to hit an arbitrary call limit. Stop when the required output is genuinely good enough or more work has no clear marginal value.
- **ChatGPT web is a preferred supported workforce**, not a mandatory dependency, and **OpenCode free models must remain capable of the full workflow**; choose among currently eligible models intelligently and recover when one disappears. The optional Codex worker may assist when enabled and strategically justified; don't require Codex and don't assume its remaining quota can be precisely measured. Never silently fall back to paid routes.
- **Luna-like browser operators** are preferred for supported low-usage Chrome/Brave/browser dispatch, task monitoring and file/result collection when executable through a supported authorized workflow. It is not a guaranteed machine-callable service just because existing Luna operator prompts work in chats.
- Keep the architecture lean: the first slice needs direct OpenCode CLI, saved state, a simple planner/worker interface and the basic quality checks. No mandated OmniRoute/9Router, model gateway, standing swarm, vector context server or elaborate optimizer. Add a specialist component only when it solves an observed need.
- **Coding implementer context:** repository instructions plus the actual assigned change, relevant source code and the current build state. Longer context is welcome when justified; mechanical orchestration need only route tasks and preserve results, not micromanage engineering reasoning.

**Operational examples:** unchanged Classroom poll → deterministic check; new Stream task → AI understanding; semester presentation → full relevant teacher PDFs and drafts sent to eligible ChatGPT web workers via supported browser operator, or independent free OpenCode/Codex as appropriate; final file receives actual quality checks; configured eligible school submission → trusted executor checks policy/version/destination and confirms receipt; unavailable capability → private saved output and honest fallback.
