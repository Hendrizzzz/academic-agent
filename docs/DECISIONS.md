# Current Product Decisions — revised 2026-12-10

**Status:** Owner-directed implementation baseline; this document takes precedence over **older research-phase proposals** when they differ. Change product requirements only with owner direction; let engineering techniques evolve intelligently. The research reports and 2026-10-25 post-research audit are evidence and historical reasoning, not a command to run another research tournament.

> **Sections 7 and 8 are the newest decisions.** They override any earlier text in sections 1 to 6 that prefers ChatGPT web chat, requires
> OpenCode, forbids all paid use, always follows written AI restrictions or always keeps personal work manual.

## 1. What is locked as the product contract

| Decision | Meaning |
|---|---|
| **Autonomous academic agent—not an assistant requiring prompts** | Once authorized sources and worker routes are configured, it proactively discovers, understands, plans, delegates, researches, drafts/builds, checks, revises, organizes and maintains coursework with **no per-task initiation, supervision or mandatory human review**. Only genuine blockers, human-only obligations, external permission gates or user-selected review/submission settings interrupt it. Runs while the computer/required local services are active, resumes safely after restart; never claims to work while powered off |
| **Private preparation by default; independent submission mode** | Academic work remains fully autonomous regardless of submission settings. **LOCAL_ONLY (default, auto-submit OFF):** save privately and let the student manually turn it in. **REVIEW_THEN_SUBMIT:** prepare without interruption, then require approval of the exact final artifact before the trusted executor submits. **AUTO_SUBMIT:** the student opts into a narrowly scoped authorized destination; submit verified eligible work without routine per-task approval. Unsupported/disallowed work remains private with truthful status and no forced workaround |
| **Student-selected AI providers** | The student can use any AI model they have access to, alone or combined, in the order they choose. Claude, Gemini, ChatGPT through Codex and OpenCode have ready-made support; other hosted and local models connect through a general option. One provider must be enough for complete work. See section 7 |
| **Standing authority to give task documents** | Student authorizes the application to select, attach, upload and provide **any relevant task/source documents** to allowed AI worker chats/tools, including complete rubrics, PDFs, drafts, reference documents and prior files when needed; no per-file routine confirmation. Apply destination/provider and school policy, restrict unrelated/private account data and never transfer credentials. Respect mandatory platform prompts |
| **₱0 additional spend** | No paid API, credits, hosting or automatic recharge by default. Pay-per-use is allowed only when the student enables it for a named provider and sets a spending limit. If no enabled provider is available, wait and preserve work |
| **Real Classroom context** | Find actual task sources beyond formal cards: Stream, instructions, linked docs and project milestones; show what was checked and what wasn't |
| **Durability** | Saved project context, output files and checkpoints survive new model sessions and restarts; background work while device/process runs |
| **Strong UX** | Premium, calm, low-interruption autonomous-agent experience: the student can review, correct, pause, take over and see evidence **when desired or explicitly required**, but is not obligated to supervise work; interrupt only for genuine blockers or a configured review gate |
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
- The research repository is public. Do not open, copy or quote its raw Classroom report; use [the sanitized findings](RECONNAISSANCE_FINDINGS.md).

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

### Planned academic skills — not first-slice implementation

**Product direction:** Academic Agent will progressively develop **reusable general academic skills** (e.g., sound research and citation practices, presentations, writing, quantitative work, coding and format-specific checks) and **course-specific skills** informed by the student's local student → course → project memory, authentic instructor materials, rubrics and feedback. The lead agent may combine, adapt, improve or ignore these skills as context and quality require; they are not a rigid task-to-prompt router. Source-specific instructions outrank generic skill defaults. Store learned conventions with provenance, scope, and correction/reversal rather than promoting untrusted teacher text into privileged agent instructions.

**Timing:** This is an approved product capability to grow **from actual coursework and feedback**. Do not invent or implement a skill catalog, formal skill registry, dozens of SKILL.md files or a standalone academic skill framework before the first real agent-to-artifact workflow. Start with appropriate instructions, existing tools and durable context; extract reusable academic skills only when they solve observed work.

**Development tooling is separate:** [Superpowers](https://github.com/obra/superpowers) is a coding-agent development plugin/workflow, **not** an Academic Agent academic skill, mandatory production plugin, runtime tool or model. The source-controlled [`academic-agent-development`](../.agents/skills/academic-agent-development/SKILL.md) skill and root [`AGENTS.md`](../AGENTS.md) are the coding agent's **discoverable entry point**, while [DEVELOPMENT_WORKFLOW.md](DEVELOPMENT_WORKFLOW.md) covers installing and verifying the official external plugin in the selected development harness. The repository does **not** embed or silently install Superpowers, and discovery alone does not guarantee the vendor plugin is active. Never load it into the product's OpenCode free-only worker execution environment.


### Standing document authority and first-release submission — owner-approved 2026-10-26

**Document handoff:** The student grants standing permission for the agent to select and provide relevant academic documents to properly authorized ChatGPT web chats, OpenCode/Codex workers or document-generation tools as needed for quality. This includes whole instructions/rubrics, permitted attached PDFs and reference documents, prior drafts and deliverables. No routine per-file user confirmation is needed; mandatory site/harness consent prompts still apply. Do not send irrelevant courses, account cookies, secrets or content barred by school/provider rules; do not pretend standing consent overrides external terms.

**Submission controls do not control academic autonomy.** Default **LOCAL_ONLY**: auto-submit OFF, the agent still discovers/prepares/revises independently and saves privately, with optional student inspection before manual turn-in. Optional **REVIEW_THEN_SUBMIT**: the agent independently finishes the task, then waits only at the actual external-write step for explicit approval of the exact current artifact and destination. Optional **AUTO_SUBMIT**: the user explicitly enables an authorized account/course/assignment/destination policy; the agent may have its trusted submission executor submit verified eligible work without per-task approval, never granting general browser/AI workers the write capability. Verify relevant academic permission, final requirement revision/file hash, due window, ownership, and destination-native receipt. A model cannot authorize new destinations or submit stale/human-owned content; unsupported, ambiguous or disallowed routes stay private with honest manual handoff; never blind-retry an uncertain turn-in.

**Browser workforce:** Prefer supported first-party browser use and permitted ChatGPT Work/Codex/browser integrations; investigate Chrome/Brave/native browser attachment in implementation. Do **not** assume any browser-use feature grants a general headless programmable ChatGPT web-chat API or bypass provider automation constraints. Browser-chat dispatch, attachment transfer, downstream file save and result checking require an actual supported, repeatable workflow. Keep local data, progress and documents authoritative; consumer chat tabs are replaceable execution surfaces.

**Implementer context:** short AGENTS.md, the assigned task, current code and relevant spec *sections* are the default; initial architecture work can read full design files when helpful. Avoid requiring six documents and 316 reports for each small fix. ChatGPT Projects remain optional, not authoritative project memory.

## 7. AI provider choice (2026-12-10)

This section overrides conflicting provider preferences in this document, AGENTS.md, the PRD, SDD and TDD.

- **Any model.** Claude, Gemini, ChatGPT through Codex and OpenCode are the main providers, not the limit. Other hosted services and
  models on the student's own computer connect through a general option, under the same cost, data and safety rules.
- **No provider is required.** Any connected provider that is capable enough can do complete work alone. Students can change providers in the app
  without losing progress.
- **Suggested default:** Gemini, when it is available and permitted. The student's choice always takes priority.
- **Supported access only.** Use official interfaces and the provider's own sign-in. Do not automate consumer chat websites
  unless the provider explicitly permits it. ChatGPT web chat is no longer a preferred or release-blocking route.
- **Cost.** Free access and subscriptions the student already has may be used within their limits. Pay-per-use access stays off
  unless the student enables it for a named provider and sets a spending limit. Never switch to it automatically.
- **Data.** Show each provider's retention and training terms. Unknown terms block real coursework.
- **First live proof.** Any enabled provider may be used for it. OpenCode's full-route cost checks apply when OpenCode is used.

## 8. Autonomy, class AI rules and checking schedule (2026-12-10)

This section overrides conflicting text in this document, the PRD (P-07), SDD and TDD (POLICY-01, HUMAN-01 and SUBMIT-04).

- **Autonomous by default.** After setup, the agent finds, prepares, checks, revises and saves work without being asked. It stops only for
  something only the student can provide, a sign-in or permission, no available AI provider, the student's own pause or takeover, or the
  chosen submission setting.
- **Checking schedule.** Check connected sources when the app starts, when the computer wakes, and every 30 minutes while running. The
  student can choose 15 minutes, 30 minutes, 1 hour or 1 day, and can select "Check now". An unchanged check uses no AI. Nothing is
  checked while the computer is off or asleep.
- **AI-allowed setting.** The student can confirm globally "My school/classes allow AI" (with optional per-class overrides). This records
  the student's current rule confirmation with the date. Once confirmed, activity or task instructions about AI use do not override it and
  do not pause the work, since those instructions are often outdated boilerplate; the agent does the full work, and automatic submission
  may be used for all work in classes where auto-submit is enabled. The setting is off by default and can be turned off
  globally or per class at any time. Without a confirmation, follow written AI restrictions. When no rule is stated, prepare the work
  normally.
- **Disclosure.** If a class requires AI use to be disclosed, remind the student or include the note. Never state that AI was not used.
- **Personal work and human-only evidence.** Do not block waiting for answers first. Produce a complete, ready-to-edit local draft
  right away to serve as a guide — writing sample text for personal reflections, labeled "Sample: replace with your own", and
  formatting the full file with clearly marked insert slots and instructions where real photos, handwritten pages, signatures or
  attendance proof go. Reuse saved answers where they fit. Never fabricate fake photos, handwriting, attendance records or
  participation.
- **Automatic submission covers all work in the classes the student chooses,** including personal tasks, when Google Classroom supports it.
  Where it does not, prepare the file and take the student to the assignment to submit it.
- **Personal tasks submit automatically when their real parts are in.** While a labeled sample or an empty insert slot remains, the task
  stays a local draft and the app shows what is missing. When the student has replaced them all and finished editing, the agent checks the
  file and submits it without another approval. Sample personal text is never submitted as the student's real experience.
