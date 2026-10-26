# Current Product Decisions — revised 2026-10-26

**Status:** Owner-directed implementation baseline; this document takes precedence over **older research-phase proposals** when they differ. Change product requirements only with owner direction; let engineering techniques evolve intelligently. The research reports and 2026-10-25 post-research audit are evidence and historical reasoning, not a command to run another research tournament.

## 1. What is locked as the product contract

| Decision | Meaning |
|---|---|
| Autonomous **academic work preparation** | Discover, understand, research, draft/build, verify, revise and organize genuine local deliverables without continuous student supervision |
| **Preparation is private by default; configurable v1 submission** | Draft/build/verify and retain local artifacts routinely. In v1, explicitly configured per-destination automatic submission is an intended capability only when authorized and supported; otherwise remain local with truthful WAITING/MANUAL status, not fake submission |
| **Preferred ChatGPT web workforce** | Intelligent lead dynamically chooses ChatGPT web workers, free OpenCode models, optional enabled Codex or combinations; ChatGPT browser-chat workforce is preferred when supported, appropriate and effective, **not** mechanically required for every task |
| **Standing authority to give task documents** | Student authorizes the application to select, attach, upload and provide **any relevant task/source documents** to allowed AI worker chats/tools, including complete rubrics, PDFs, drafts, reference documents and prior files when needed; no per-file routine confirmation. Apply destination/provider and school policy, restrict unrelated/private account data and never transfer credentials. Respect mandatory platform prompts |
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
| School integration | Read-only source acquisition plus a **separate, opt-in authorized submission executor** | Source reader never gains writes; exact approved destination, account, artifact/version and receipts required for configured submission; access limitations remain real |
| AI workforce | Agent-led adaptive routing: **ChatGPT web browser chats preferred** when legitimately usable, native OpenCode eligible free models independently capable end-to-end, optional user-enabled Codex; Sol-like intelligent lead and Luna-like lightweight browser operators are **role preferences** | No hardcoded model name, agent count, browser harness or chat limit; supported browser use and result return must be validated instead of assuming website automation is an API |
| Files | Reuse existing document, slides, spreadsheets, code and rendering tools | Exact libraries chosen by implementer |
| Packaging | Local install, tray and future autostart | Installer/updater approach after useful vertical slice |

### Decision tiers — what an SDD lock actually means

1. **Locked product promises (PRD):** autonomous academic preparation; **browser-chat-preferred adaptive AI workforce**, broad authorized relevant-document handoff, independently functional OpenCode-free-only execution, optional enabled Codex, source-grounded obligations, authentic human facts, durable projects and quality, zero new spending, **opt-in first-release automatic submission wherever permitted and actually supported**, excellent quiet UX. Changing these requires the student's explicit decision.
2. **Locked observable SDD contracts:** source identity/freshness/coverage, project and work-order state recovery, enforceable model eligibility for billable routes, source-access isolation, permitted document egress, verified local artifacts, optional configured submission with true destination receipt and ambiguous-outcome safety, and meaningful review/revision. They define what must be true, **not** fixed modules, APIs, model IDs, database schemas or exact process counts.
3. **Selected starting architecture, revisable:** Windows-first Electron + React/TypeScript, separately managed local Node agent, SQLite + local project files, **supported browser-harness/ChatGPT web-chat workers**, native OpenCode agents/CLI and optional Codex. Change a major method when the evidence from implementation shows a better one that preserves tiers 1–2; record the reason briefly.
4. **Not locked:** packages, UI composition, IPC/ORM, exact OpenCode config, provider/model rankings, context retrieval, how many agents run, internal planning/prompts, scheduler/browser strategy, versioning and implementation order.

**Expect real bugs, unavailable interfaces and better ideas.** Developers should fix and improve freely, update SDD/TDD examples where real behavior differs, and record consequential architecture changes without restarting research. Ask the student only to weaken a locked outcome, enable school writes or allow additional spending.


## 3. What is deliberately NOT locked

Package versions, folder organization, npm libraries, ORM, UI component library, CSS and animation framework, whether to use Git per project, exact model ranking heuristics, model benchmark strategy, scheduler/IPC implementation, browser extension, coding-test tooling, deployment details and implementation order. Do not demand an ADR for routine coding choices.

A change to the recommended Electron/TypeScript shape is allowed if it genuinely improves the same product and the owner can still install and use it. Record significant deviation and rationale in a short note here. **Do not reduce the app to a tracker/sidecar**, remove ChatGPT web as a preferred eligible workforce, omit independently functional OpenCode-free-only execution, or expose school-write actions without the student's destination-specific configuration.

## 4. Resolved tension with earlier documents

- **Superseded on 2026-10-26:** the no-submit-even-with-opt-in restriction. First-release **optional configured auto-submission** is now part of the intended product; local-only remains default. School API/browser capabilities and teacher rules still determine whether a given destination is eligible. Submission must have a verifiable destination receipt and no blind retry after ambiguous outcomes.
- Earlier SDD/TDD treated stack entirely open and emphasized submission gates and extensive evaluation; **superseded** by current local-autonomy system contracts and lightweight development checks.
- Earlier post-research audit favored a no-build/sidecar/full-agent comparison; the owner has **decided to build the full autonomous-preparation direction directly**. Evidence/coverage tracking remains a component inside it.
- Earlier AI router suggestion treated Codex as superior to free OpenCode by default; **superseded**. OpenCode-free-only must produce real end-to-end work, and the free-first mode is default.
- **Superseded on 2026-10-26:** OpenCode as default preferred primary executor. The lead now **prefers supported ChatGPT web workers** when useful, while dynamically choosing OpenCode/free-only, optional Codex or combinations. The old Sol-planner/Luna-browser operator research pattern is a meaningful reference, not proof of a stable headless browser-chat API.
- **AI permission silent?** Prepare the complete private draft normally when school/provider data-sharing is permitted, without repeated permission questions. Do not invent personal participation or disregard an explicit instructor restriction. No school submission unless its independent configured submission contract passes.
- The original Classroom report is **already stored in the PRIVATE research repository**; do not copy its confidential contents to public repos or external research summaries.

## 5. Known external realities, not a reason to postpone building

A school may block read-only API authorization or some linked files; free OpenCode offerings may change or disappear; Codex usage can have plan limits; external model output quality varies. The app must handle these truths without inventing access, enabling payment, or losing local work. No promise is made that every specific school source is technically accessible or every academic artifact flawless on first pass.

**Implementation starting point:** [IMPLEMENTATION_HANDOFF.md](IMPLEMENTATION_HANDOFF.md) → [PRD.md](PRD.md) → [SDD.md](SDD.md) → [TDD.md](TDD.md).

## 6. Agent-led quality and usage balance — locked 2026-10-25

**Optimize for the best achievable work with intelligent use of available context, models and usage—not the fewest tokens or calls.** The previous rigid instruction to always use one worker, only short context and minimal review was too restrictive. Efficiency means avoiding *waste*, not refusing useful thinking.

- **An intelligent lead agent makes the work strategy.** A capable Sol-like lead and Luna-like lightweight browser operators are useful initial **roles**, not guaranteed callable model identities or fixed wiring. On each meaningful task, it decides what needs understanding, which source files and prior state to read, what quality bar applies, which eligible workers/tools are useful, whether to parallelize independent subtasks, and whether further review would improve the result. This can be an available free OpenCode model. Avoid hardwired backend rules such as "drafting always goes to X" or "exactly one agent / exactly two reviews." The backend executes work, saves state and enforces the non-negotiable cost/account/permission limits; it is not a substitute for agent reasoning.
- **Adaptive effort.** For routine, low-consequence operations, use cheap/low-usage agents, simple tools or no model call. For difficult or consequential academic deliverables, permit longer context, additional research, iterations, specialist workers and independent reviews **when they materially improve the result**. Check actual progress and diminishing returns; neither endless loops nor fixed artificial limits.
- **Sufficient context, not artificially tiny context.** Assemble the relevant assignment, complete rubric, necessary teacher/source revisions, project files, decisions, prior artifacts and current checkpoint. Let file-capable workers read local references and use source-linked retrieval where useful. Reuse unchanged results; do not flood workers with unrelated courses, all 316 reports, or entire old conversations. If the task legitimately needs long context, give it long context.
- **Dynamic model choice.** OpenCode free models are first-class, discoverable and swappable. The lead may use different eligible free models for planning, research, coding, drafting and quality checking according to actual capability and observed performance, not a rigid "free = simple" assumption. Explicit **OpenCode-free-only** mode must remain fully operational for end-to-end preparation.
- **Codex use should be selective, not suppressed.** When the student has enabled Codex use, the lead can call it for meaningful improvement—including complex work, quality review, or a task where a stronger worker is more efficient overall—within the user's preference and available allowance. No need to exhaust cheap models first if that would waste time/usage or damage quality. Do not repeatedly spend Codex on unchanged or mechanical work. When Codex is disabled, never invoke it.
- **Luna-style low-usage browser operators** are a preferred fit for supported repetitive dispatch, tab monitoring and file/result capture, **if an actually supported, permissioned execution route exists**. The owner's earlier "Luna" operators were named browser/Codex workflows, not proof of a universal callable model API or unlimited quota. Treat them as possible workers, not required infrastructure.
- **No token theater.** Observe actual token/usage figures when a provider exposes them; otherwise report that quota/usage is unknown rather than invent counts. Cache source snapshots, reuse verified outputs and hand off saved checkpoints to avoid repeated full-context prompts. Prefer value gained per unit of scarce usage; do not impose a global arbitrary prompt-size ceiling.
- **Lean implementation remains the starting point.** Reuse OpenCode's native primary agents, subagents, permissions, tools and context compaction wherever they fit. Direct OpenCode CLI, optional Codex CLI and a small durable task/worker adapter are sufficient initially. Do not build a duplicate general-purpose agent planning framework. Do not require OmniRoute/9Router, a custom gateway, a standing multi-agent swarm, a context service or a complex optimizer before a real need appears. Agents may delegate/parallelize dynamically; that does not require adopting a heavyweight orchestration framework.
- **Hard constraints remain:** ₱0 additional charges; provider/auth/data-sharing restrictions; **no unconfigured, unpermitted or unverified school/external writes**; real human participation must not be fabricated. A small backend gate enforcing these boundaries is appropriate. It must not micromanage the agent's intelligence.

**Free-only must cover the entire effective model call graph:** primary agent, inherited/overridden subagents, optional small/helper model, hidden title/summary/compaction or similar maintenance calls, retries and fallback routes. A free primary model is insufficient if an internal helper can be billed. Inspect the installed OpenCode version and actual merged configuration; positively verify, safely replace/disable, or block any unverified route. See https://docs.opencode.ai/docs/agents/ and https://docs.opencode.ai/docs/config/.

**Quality and personalized context:** Check the *substance* of each deliverable against task rubrics, citations/facts/calculations, visual legibility and executable tests when applicable—not just file existence. Use simple sourced, editable and reversible **student-wide → course → project** preferences, feedback and memory; do not treat AI guesses as verified personal facts. In addition to Needs you / Ready / Changed, expose **Upcoming / Next 7 days**, because ordinary due work matters.


**Default product behavior:** **Balanced / ChatGPT-web-preferred adaptive workforce** when supported and beneficial, with OpenCode free-only fully independent, and optional authorized Codex. "Balanced" is not "minimum tokens" and "free-only" is not "low intelligence."

### Standing document authority and first-release submission — owner-approved 2026-10-26

**Document handoff:** The student grants standing permission for the agent to select and provide relevant academic documents to properly authorized ChatGPT web chats, OpenCode/Codex workers or document-generation tools as needed for quality. This includes whole instructions/rubrics, permitted attached PDFs and reference documents, prior drafts and deliverables. No routine per-file user confirmation is needed; mandatory site/harness consent prompts still apply. Do not send irrelevant courses, account cookies, secrets or content barred by school/provider rules; do not pretend standing consent overrides external terms.

**Submission:** Default **prepare locally**. In the first release, include configurable auto-submission/auto-attachment where technically supported and authorized, scoped to a chosen account/course/assignment/destination and artifact/version, with relevant academic permission, verification, idempotent preflight, post-action destination-state receipt, and honest uncertain/blocked states. A model must never unilaterally authorize a new destination or submit stale/human-owned work; the trusted local submission component enforces settings. Where API/browser submission cannot be supported, retain the file and show manual handoff—never claim success.

**Browser workforce:** Prefer supported first-party browser use and permitted ChatGPT Work/Codex/browser integrations; investigate Chrome/Brave/native browser attachment in implementation. Do **not** assume any browser-use feature grants a general headless programmable ChatGPT web-chat API or bypass provider automation constraints. Browser-chat dispatch, attachment transfer, downstream file save and result checking require an actual supported, repeatable workflow. Keep local data, progress and documents authoritative; consumer chat tabs are replaceable execution surfaces.

**Implementer context:** short AGENTS.md, the assigned task, current code and relevant spec *sections* are the default; initial architecture work can read full design files when helpful. Avoid requiring six documents and 316 reports for each small fix. ChatGPT Projects remain optional, not authoritative project memory.
