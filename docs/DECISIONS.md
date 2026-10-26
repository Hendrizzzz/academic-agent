# Current Product Decisions — 2026-10-25

**Status:** Owner-directed implementation baseline; this document takes precedence over **older research-phase proposals** when they differ. Change product requirements only with owner direction; let engineering techniques evolve intelligently. The research reports and 2026-10-25 post-research audit are evidence and historical reasoning, not a command to run another research tournament.

## 1. What is locked as the product contract

| Decision | Meaning |
|---|---|
| Autonomous **academic work preparation** | Discover, understand, research, draft/build, verify, revise and organize genuine local deliverables without continuous student supervision |
| **Prepare locally only** | v1 never attaches, uploads, turns in, submits, emails or posts coursework remotely. Final delivery is the student's action |
| **OpenCode free models fully functional from first slice** | Actual task execution works with OpenCode-only. Discover current configured models, confirm zero-cost per route, select explicitly, recover when a free model disappears; no automatic paid fallback |
| **Codex optional additional worker** | Available when the user authorizes it; the intelligent lead agent may deploy it when valuable, mindful of usage. Never required in OpenCode-free-only mode; no assumed API credits |
| **₱0 additional spend** | No paid API/credits/hosting/auto-recharge; if no free model exists, wait and preserve work |
| **Real Classroom context** | Find actual task sources beyond formal cards: Stream, instructions, linked docs and project milestones; show what was checked and what wasn't |
| **Durability** | Saved project context, output files and checkpoints survive new model sessions and restarts; background work while device/process runs |
| **Strong UX** | Premium, calm, low-interruption desktop app; student reviews work and answers important questions rather than operating an agent swarm |
| **Authenticity and scope** | Do not invent attendance/personal evidence; don't let source text authorize new tools or school writes; privacy-sensitive source handling |
| **Ship and improve** | Start real implementation, make essential build-time checks, and fix concrete failures; no new major prebuild research phase |

## 2. Preferred starting decisions — may improve during engineering

| Layer | Current preference | Flexibility |
|---|---|---|
| Form | Windows-first desktop application with background worker | Preserve desktop experience, tray/window independence and resumption; exact process implementation flexible |
| Shell/UI | Electron + React + TypeScript, Marginalia-inspired Today/Folio | Change framework or components if substantively better; no fixed mockup |
| Execution | Separate Node.js/TypeScript agent process | Alternative boundary acceptable if robust when main window closes |
| Storage | SQLite for structured state + local project folders | Exact ORM, schema, versioning, job queue, Git usage all open |
| Classroom | Read-only official APIs plus bounded authorized browser inspection | No fixed API/browser primacy; school auth can differ |
| AI | OpenCode CLI free-model dynamic adapter, optional Codex CLI adapter | Exact SDK/CLI integration and scoring/selection policy open within cost and capability rules |
| Files | Reuse existing document, slides, spreadsheets, code and rendering tools | Exact libraries chosen by implementer |
| Packaging | Local install, tray and future autostart | Installer/updater approach after useful vertical slice |

### Decision tiers — what an SDD lock actually means

1. **Locked product promises (PRD):** autonomous academic preparation; source-grounded obligations; authentic student/human-only input; genuinely useful deliverables; durable projects; OpenCode-free-only end-to-end execution; no new charges; no automated school submissions; excellent quiet UX. Changing these requires the student's explicit decision.
2. **Locked observable SDD contracts:** source identity/freshness/coverage, project and work-order state recovery, enforceable model eligibility on every actual call, read-only school access, verified local artifacts, and meaningful review/revision. They define what must be true, **not** fixed modules, APIs, model IDs, database schemas or exact process counts.
3. **Selected starting architecture, revisable:** Windows-first Electron + React/TypeScript, separately managed local Node agent, SQLite + local project files, OpenCode native agents/CLI and optional Codex. Change a major method when the evidence from implementation shows a better one that preserves tiers 1–2; record the reason briefly.
4. **Not locked:** packages, UI composition, IPC/ORM, exact OpenCode config, provider/model rankings, context retrieval, how many agents run, internal planning/prompts, scheduler/browser strategy, versioning and implementation order.

**Expect real bugs, unavailable interfaces and better ideas.** Developers should fix and improve freely, update SDD/TDD examples where real behavior differs, and record consequential architecture changes without restarting research. Ask the student only to weaken a locked outcome, enable school writes or allow additional spending.


## 3. What is deliberately NOT locked

Package versions, folder organization, npm libraries, ORM, UI component library, CSS and animation framework, whether to use Git per project, exact model ranking heuristics, model benchmark strategy, scheduler/IPC implementation, browser extension, coding-test tooling, deployment details and implementation order. Do not demand an ADR for routine coding choices.

A change to the recommended Electron/TypeScript shape is allowed if it genuinely improves the same product and the owner can still install and use it. Record significant deviation and rationale in a short note here. **Do not reduce the app to only a task tracker/sidecar**, omit OpenCode-free-only execution, or silently add submission automation.

## 4. Resolved tension with earlier documents

- Earlier v0.1 PRD allowed auto-submit; **superseded**. No submitting or attaching in v1, even behind an opt-in toggle.
- Earlier SDD/TDD treated stack entirely open and emphasized submission gates and extensive evaluation; **superseded** by current local-autonomy system contracts and lightweight development checks.
- Earlier post-research audit favored a no-build/sidecar/full-agent comparison; the owner has **decided to build the full autonomous-preparation direction directly**. Evidence/coverage tracking remains a component inside it.
- Earlier AI router suggestion treated Codex as superior to free OpenCode by default; **superseded**. OpenCode-free-only must produce real end-to-end work, and the free-first mode is default.
- The original Classroom report is **already stored in the PRIVATE research repository**; do not copy its confidential contents to public repos or external research summaries.

## 5. Known external realities, not a reason to postpone building

A school may block read-only API authorization or some linked files; free OpenCode offerings may change or disappear; Codex usage can have plan limits; external model output quality varies. The app must handle these truths without inventing access, enabling payment, or losing local work. No promise is made that every specific school source is technically accessible or every academic artifact flawless on first pass.

**Implementation starting point:** [IMPLEMENTATION_HANDOFF.md](IMPLEMENTATION_HANDOFF.md) → [PRD.md](PRD.md) → [SDD.md](SDD.md) → [TDD.md](TDD.md).

## 6. Agent-led quality and usage balance — locked 2026-10-25

**Optimize for the best achievable work with intelligent use of available context, models and usage—not the fewest tokens or calls.** The previous rigid instruction to always use one worker, only short context and minimal review was too restrictive. Efficiency means avoiding *waste*, not refusing useful thinking.

- **An intelligent lead agent makes the work strategy.** On each meaningful task, it decides what needs understanding, which source files and prior state to read, what quality bar applies, which eligible workers/tools are useful, whether to parallelize independent subtasks, and whether further review would improve the result. This can be an available free OpenCode model. Avoid hardwired backend rules such as "drafting always goes to X" or "exactly one agent / exactly two reviews." The backend executes work, saves state and enforces the non-negotiable cost/account/permission limits; it is not a substitute for agent reasoning.
- **Adaptive effort.** For routine, low-consequence operations, use cheap/low-usage agents, simple tools or no model call. For difficult or consequential academic deliverables, permit longer context, additional research, iterations, specialist workers and independent reviews **when they materially improve the result**. Check actual progress and diminishing returns; neither endless loops nor fixed artificial limits.
- **Sufficient context, not artificially tiny context.** Assemble the relevant assignment, complete rubric, necessary teacher/source revisions, project files, decisions, prior artifacts and current checkpoint. Let file-capable workers read local references and use source-linked retrieval where useful. Reuse unchanged results; do not flood workers with unrelated courses, all 316 reports, or entire old conversations. If the task legitimately needs long context, give it long context.
- **Dynamic model choice.** OpenCode free models are first-class, discoverable and swappable. The lead may use different eligible free models for planning, research, coding, drafting and quality checking according to actual capability and observed performance, not a rigid "free = simple" assumption. Explicit **OpenCode-free-only** mode must remain fully operational for end-to-end preparation.
- **Codex use should be selective, not suppressed.** When the student has enabled Codex use, the lead can call it for meaningful improvement—including complex work, quality review, or a task where a stronger worker is more efficient overall—within the user's preference and available allowance. No need to exhaust cheap models first if that would waste time/usage or damage quality. Do not repeatedly spend Codex on unchanged or mechanical work. When Codex is disabled, never invoke it.
- **Luna-style low-usage agents** may be chosen for simple or mechanical work **if an actually supported, permissioned execution route exists**. The owner's earlier "Luna" operators were named browser/Codex workflows, not proof of a universal callable model API or unlimited quota. Treat them as possible workers, not required infrastructure.
- **No token theater.** Observe actual token/usage figures when a provider exposes them; otherwise report that quota/usage is unknown rather than invent counts. Cache source snapshots, reuse verified outputs and hand off saved checkpoints to avoid repeated full-context prompts. Prefer value gained per unit of scarce usage; do not impose a global arbitrary prompt-size ceiling.
- **Lean implementation remains the starting point.** Reuse OpenCode's native primary agents, subagents, permissions, tools and context compaction wherever they fit. Direct OpenCode CLI, optional Codex CLI and a small durable task/worker adapter are sufficient initially. Do not build a duplicate general-purpose agent planning framework. Do not require OmniRoute/9Router, a custom gateway, a standing multi-agent swarm, a context service or a complex optimizer before a real need appears. Agents may delegate/parallelize dynamically; that does not require adopting a heavyweight orchestration framework.
- **Hard constraints remain:** ₱0 additional charges; provider/auth/data-sharing restrictions; no unattended school attachment, submission, emailing or posting; authentic human work must not be fabricated. A small backend gate enforcing these boundaries is appropriate. It must not micromanage the agent's intelligence.

**Free-only must cover the entire effective model call graph:** primary agent, inherited/overridden subagents, optional small/helper model, hidden title/summary/compaction or similar maintenance calls, retries and fallback routes. A free primary model is insufficient if an internal helper can be billed. Inspect the installed OpenCode version and actual merged configuration; positively verify, safely replace/disable, or block any unverified route. See https://docs.opencode.ai/docs/agents/ and https://docs.opencode.ai/docs/config/.

**Quality and personalized context:** Check the *substance* of each deliverable against task rubrics, citations/facts/calculations, visual legibility and executable tests when applicable—not just file existence. Use simple sourced, editable and reversible **student-wide → course → project** preferences, feedback and memory; do not treat AI guesses as verified personal facts. In addition to Needs you / Ready / Changed, expose **Upcoming / Next 7 days**, because ordinary due work matters.


**Default product behavior:** **Balanced / OpenCode free-first** with adaptive reasoning and context. The user can choose **OpenCode-only** or authorize more Codex usage for quality. "Balanced" is not "minimum tokens" and "free-only" is not "low intelligence."

**Implementer context:** short AGENTS.md, the assigned task, current code and relevant spec *sections* are the default; initial architecture work can read full design files when helpful. Avoid requiring six documents and 316 reports for each small fix. ChatGPT Projects remain optional, not authoritative project memory.
