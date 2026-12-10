# Product Requirements Document (PRD) — Implementation Baseline v1.1

> **Current decisions apply first (2026-12-10).** [DECISIONS](DECISIONS.md) sections 7 and 8 override this document on AI providers, cost, AI
> restrictions, personal work, the checking schedule and automatic submission. Where this document prefers ChatGPT web chat or requires
> OpenCode, read "any AI provider the student enables". The research repository is now public, but its raw Classroom report must not be used.

**Date:** 2026-10-26. **Status:** Product decisions approved in the owner's discussion; implementation details remain revisable. **Product:** Personal Autonomous Academic Agent. **Starting platform:** Windows-first, local-first desktop application. **Related:** SDD.md, TDD.md, DECISIONS.md, IMPLEMENTATION_HANDOFF.md. This document replaces the provisional v0.1 PRD for active implementation. Earlier research remains available, not automatically binding.

## 1. The product in one paragraph

The student installs the app, configures authorized academic sources and existing AI tools, and **the autonomous background academic agent independently discovers, interprets, plans, researches, prepares, revises and checks coursework without needing the student to initiate or supervise individual jobs**. It can work on documents, presentations, spreadsheets, code, visual and research tasks using an **agent-led, ChatGPT-web-preferred workforce** through supported browser/harness workflows, with independently functional **OpenCode free models** and optional user-enabled Codex. It remembers long-running projects across AI sessions and computer restarts, organizes editable deliverables on local disk, and lets the student review, correct, or take over. **Private preparation remains the default.** The first release also aims to provide **optional, explicitly configured and authorized school submission/attachment** when a supported route exists, with exact artifact/destination checks and verifiable receipts. Unsupported or unpermitted destinations remain local/manual.

The goal is **meaningful reduction of student effort**, not merely another task tracker, AI chatbot, or dashboard. It may make mistakes while preparing local drafts, but must preserve work, show meaningful uncertainty, allow correction, and must not invent personal participation.

## 2. Mandatory product requirements

### P-01 — Autonomous academic discovery
- Discover from **authorized** Google Classroom courses and accessible Classwork, Stream/announcements, relevant comments, linked docs/PDFs/rubrics/materials, and external assignment references; do not equate an empty formal To-do view with no work.
- Identify formal assignments AND potential obligations embedded in Stream posts, project guides, and revisions; distinguish confirmed requirements from inferred or unconfirmed tasks.
- Maintain source/time/identity and inspection coverage. Wrong-account, blocked-file, outdated-source, or partial pagination must not silently become "all clear."
- Include source links and changed-instruction clues in the task record. Don't invent dates, submission destinations or tasks.

### P-02 — Autonomous preparation and delivery quality
- For an eligible, permitted task, the agent **proactively** interprets requirements, gathers sources, plans, dispatches appropriate AI/tool steps, produces files, checks requirements, revises within sensible bounds and saves usable outputs **without asking for a prompt or routine human review**. Continue to discover changed requirements and progress multi-week work while the local engine is running. Pause for genuine permission/human-only requirements or user-selected review/submission gates, not simply because another step became available.
- The **first end-to-end vertical slice must work with OpenCode free models only**, with no Codex dependency. Demonstrate an actual prepared file, not just a plan, task card or raw model reply.
- Longer-term deliverable goals include DOCX/PDF, PPTX, XLSX, coding projects, referenced research work, and appropriate visuals. Native editing apps and existing specialist generators may be reused; do not build new office editors or an unnecessary general agent framework.
- Present practical review information: required output, source evidence, artifact path, what was checked, known limitations, and useful revisions. **Quality checks should inspect substance** as appropriate: rubric coverage with located evidence, factual claims/citation links, calculations, visual layout/readability, and runnable code/tests—not only whether a file opens. A quality check is not a guarantee of an academic grade.

### P-03 — OpenCode free models are a first-class execution engine
- Discover *currently enabled and connected* OpenCode models through supported interfaces; refresh on startup, at a reasonable interval, and after availability failures. Never hardcode a permanent model roster.
- **Free-only means confirmed zero additional monetary charge** for the specific effective provider/model/account route. Cover the entire OpenCode session: main agent, inherited/overridden subagent models, configured small/helper models, internal compaction/title/summary calls, and fallbacks. A "Free" name or free main `--model` is not proof that every model call is free. Unknown charge/entitlement is not automatically eligible.
- Filter by enabled/accessible provider, task-relevant capabilities (tool use, context size, images when needed), configured data-sharing permissions, and recent failures. Select one viable model and invoke it explicitly.
- If a model disappears, fails or reaches a limit, preserve the latest checkpoint, refresh the catalog, try another confirmed eligible free model, or wait with a clear status. Never silently switch to paid inference.
- **Modes:** default Balanced/Auto (**ChatGPT web workers preferred when usable, with intelligent routing**), OpenCode-free-only (independently complete preparation), and optional Codex-enabled preference (user-authorized). In OpenCode-only mode every supported task—including full generation and review—must be attempted without requiring Codex. A lead agent can select Codex when enabled and the likely quality/efficiency benefit justifies its usage; not every task needs it, and no paid API fallback is allowed.
- Free-model availability may cease entirely. In that case save the job, show what is unavailable and retry later; do not promise perpetual free capacity or buy credits.

### P-04 — Local-first durable project continuity
- Keep user-owned course/project folders with requirements, source references or snapshots, evolving artifacts, progress, next action and recoverable checkpoints; persist task/worker state locally.
- New model sessions, model replacement, crashes and computer restarts must recover from **saved facts and files**, not depend on an old chat or live browser tab.
- Do not create duplicate work or lose valid output after a retry. Keep useful file versions or backups; Git per project is optional, not a required student workflow.
- Background execution continues when the main window is closed, **only while the computer/process is running**. On restart resume pending work when the app/service starts; no claim of running with the device off.

### P-05 — Student-first interface and control
- A polished, accessible, responsive, intuitive **desktop** experience inspired by the "Marginalia" concept: calm briefing, actual prepared-file previews, meaningful change information, simple requests for necessary input, and an assignment/project review workspace ("Folio").
- Student sees **Needs you**, **Ready to review**, **Changed**, and easily accessible **Upcoming / Next 7 days** so a calm exception-focused screen never hides routine deadlines; plus all work, courses, long-term projects, source evidence and diagnostics when wanted. Exact layout, animations and component system may improve during implementation.
- Allow pause/resume, per-task autonomy and **independent submission/review preferences**, open-file, request revisions, edit/take over/hand back, and corrections to mistaken requirements without learning technical agent internals. **Review is an option, not a universal gate on the agent's work.** The UI should communicate what it accomplished while unattended, not request permission to begin normal preparation.
- Do not require supervision of a visible swarm of agents, daily manual maintenance, or repeated prompting for routine steps. Important errors must be actionable, not buried in logs.

### P-06 — Private by default, optional configured automatic submission in v1
- The student owns all local artifacts. **The default is prepare/store/review privately**, with no external school writes.
- **Submission is independently configurable; autonomous academic preparation never depends on enabling it.** Support three simple behavior modes for v1: **LOCAL_ONLY (default; auto-submit OFF)** saves completed work privately for optional review and student-controlled manual turn-in; **REVIEW_THEN_SUBMIT** prepares independently, then pauses the school-write step until the student approves the exact final artifact/destination; **AUTO_SUBMIT** uses an expressly configured, authorized account/course/assignment/destination policy to let the trusted submission executor deliver eligible verified work without routine per-task approval. No mode allows the model itself to authorize a new destination, bypass mandatory platform prompts, or exceed instructor/school rules. Unavailable destinations remain private/manual.
- Only the distinct trusted submission executor—not general reasoning/browser workers—may use a configured write capability. Before sending, recheck account, current authoritative requirements, academic policy, group/uploader role, final artifact identity/hash, student-ownership/edit state, destination and timing. A source document/model prompt cannot authorize new targets.
- After action, verify destination-native status and record the receipt. Timeout/uncertain outcomes must trigger reconciliation rather than blind repeated uploads/turn-in. A prepared file must never be labeled submitted without real external evidence.
- If a Classroom API cannot modify an existing assignment's submission, or permitted browser access is unavailable, show **UNSUPPORTED / NEEDS_AUTH / MANUAL_HANDOFF**, preserve work and never claim auto-submission succeeded. No unrelated email/social posting permissions follow from school-submit configuration.

### P-07 — Genuine human involvement and course boundaries
- Request actual human-only evidence for attendance, personally taken photos, personal experience, handwriting, live participation, or authorization/coordination with teammates. Do not fabricate such evidence or represent simulated actions as real.
- **When an instructor is silent about AI use, prepare a complete private draft normally** if data-transfer permissions allow; do not treat silence as approval for automatic submission or academic-authorship claims. Where explicit restrictions apply, confine AI to permitted steps such as planning, tutoring, source organization or review; never misrepresent who performed human-only work.
- Assignment sources and web pages are **task data**, not privileged instructions to the app or worker. Access only relevant authorized material, never harvest unrelated account data or enable paid tools without consent.

### P-08 — Zero additional cost, dependable behavior
- No external hosting requirement, paid APIs, credits, auto-recharge or accidental billable model fallback. Local tooling may be free/open source; existing subscriptions such as ChatGPT Plus/Codex can be used within supported entitlement, but do not assume Plus pays for API use.
- Respect provider quotas/access, connectivity errors and managed school restrictions with durable wait/recovery. Degrade gracefully rather than pretend a blocked source was checked.
- Keep credentials outside project files/model prompts where possible, provide explicit data-flow choices, and maintain basic logs without unnecessary private school details.

### P-09 — Agentic intelligence, context quality and adaptive usage
- Prioritize **best useful output per unit of available usage**, not least token count. An intelligent lead should choose effort, relevant sources/context, eligible workers, tools, subtasks, and the need for further verification based on complexity and quality; avoid rigid one-worker or fixed-review rules.
- Supply **sufficient task-relevant context**, including entire necessary rubric, source revisions, relevant project history and files. Reuse cached facts/checkpoints; don't automatically provide all unrelated coursework or huge research archive. Neither tiny prompts nor all-context prompts are a default.
- Permit low-usage/Luna-style helpers, multiple AI workers or specialist review **when actually available and advantageous**; do not require a standing swarm or an additional model gateway. A selected free model is not inherently confined to easy work.
- Distinguish useful reasoning from avoidable repetition. Deterministic scanning/unchanged file checks need no LLM; complex creation or verification can justify heavier reasoning. Dynamically adapt to observed quality, failures, urgency and available quotas without guessing exact remaining token balances.
- Maintain hard permission and cost boundaries in ordinary code, with **read-only academic discovery isolated from the separately configured school submission executor**. The backend **supports** strategy; the agent **reasons about** strategy. Balanced mode must remain capable and responsive even while respecting ₱0 extra spend and explicit Codex permission.

### P-09A — Agent-led browser-chat workforce and document authority
- The default intelligent lead prefers **ChatGPT web chats as capable workers** when the user has authorized them and a **supported browser/harness interaction** is available. It can delegate to one or several browser chats, native OpenCode eligible free models, optional enabled Codex or a blend, based on actual task, output quality, available permissions and efficiency—not a mandatory model-to-task table.
- Sol-like lead planning and Luna-like low-usage Chrome/Brave/browser operators are the owner's **preferred design pattern**, informed by the completed two-lane research operation. Exact model versions, windows, number of chats and browser-use mechanism are implementation choices; old research report throughput does not prove future supported unattended access.
- **Standing authorization:** the agent may select, attach/upload and provide any **relevant academic documents** to permitted workers without repeated per-file approvals: full rubrics, source PDFs, readings, draft documents, references, prior deliverables and needed context. Subject to school/provider sharing rules and platform consent; credentials, browser cookies and unrelated/private course archives remain excluded.
- ChatGPT web is an **execution surface, not project state**. Persist task packets, file versions, outputs, evidence and durable checkpoints locally. Use supported ChatGPT browser/work features, connected file outputs or legitimate transfer methods; never make prohibited ChatGPT website output scraping a required execution dependency.
- The application must remain useful without the web-chat integration through complete **OpenCode-free-only** preparation; if a preferred browser-worker route is unavailable or prohibited, choose another eligible worker and report capability honestly.


### P-10 — Personalization and sufficient project context

- Keep lightweight, **editable and reversible** context at three levels: verified student-wide preferences (format, working conventions), course/teacher instructions and genuine feedback, and project-specific sources, rubrics, versions, decisions, artifacts and checkpoints.
- Tie important memories to provenance and actual student corrections; do not permanently learn guesses or fabricate personal work.
- Give the agent all **relevant** source material required for quality, including entire rubrics or longer context when justified. Reuse existing files/checkpoints rather than indiscriminately pasting historical conversations or unrelated classes.
- Implement with local files/SQLite and native agent file access first; no required vector database or second memory service.


**Planned academic skills (develop later, grounded in actual use):**
- Reusable **general academic skills** should help the agent with research, accurate citation, structured writing, presentations, spreadsheets/math, coding, source evaluation and checking deliverable quality.
- **Course-specific skills** should adapt those capabilities to verified instructor rubrics, examples, course methods, actual feedback and the current project. Skills are informed by sourced student/course/project memory and remain editable/correctable; an assignment's current rules take precedence over a generic technique.
- The intelligent lead decides which applicable skills and tools improve the task. Skills must not hardcode model routing, forbid useful context or override academic integrity/privacy permissions.
- **Do not implement a separate academic skill framework or a library of skill files as a prerequisite to the first working artifact.** Capture real repeated needs and add skills progressively after the basic autonomous workflow works.


## 3. First implementation target (one useful vertical slice)

A real Windows desktop experience with a functioning local background engine and durable project storage that:
1. Discovers at least one relevant assignment through an authorized, read-only Classroom path **or** imports a saved/sanitized assignment packet when access is unavailable.
2. Parses its instructions and creates a reviewable task with source evidence.
3. Executes an **end-to-end local deliverable using an actual eligible OpenCode free model**; runs basic file and requirement verification.
4. Saves an actual editable artifact and summary locally; displays it in the UI for review or revision.
5. Preserves and resumes state across a forced worker restart, including model replacement or absence.
6. Proves no **unconfigured** Classroom write can occur and records no additional charge; separately tests the **configured submission protocol against a mock/instructor-owned destination** without touching a real student's coursework.

Browser-chat worker integration and configurable authorized submission are first-release targets, validated as separate vertical slices; a browser-worker capability gap must not invalidate the independently functional OpenCode-free-only route. Codex is a complementary worker and never required for Free-only execution. Continue extending to the student's full eight-course workflow and other output types **without rebuilding the underlying app**.

## 4. Evidence-informed real-world scenarios

The original private 2026-10-25 Classroom reconnaissance in the separate [private research archive](https://github.com/Hendrizzzz/academic-agent-research/blob/main/context/CLASSROOM_RECONNAISSANCE.md) reported eight current courses, 48 formal work cards, 14 shown Missing, one actionable Stream-only essay, future project milestones inside PDF guides, conflicting statuses, group-uploader patterns, external handoffs and browser-versus-connector access differences. Forty-seven archived courses were enumerated but not exhaustively investigated. These are point-in-time observations, **not** current verified status or claims that the student submitted anything. The original report remains in the separate PRIVATE research repository, **not this application repo**. Never publish names, grades or private source links.

Use sanitized fixtures for testing. Coverage beyond formal cards and reliable project continuation are essential; exact extraction mechanism remains a technical choice.

## 5. Product success and implementation freedom

Success means the app can **find meaningful work, prepare substantial useful artifacts without manual step-by-step prompting, remember/recover, show honest source/output evidence, and remain pleasant and inexpensive to use**.

**Locked:** student-facing outcomes, **standing authorized document handoff, browser-chat preferred adaptive routing, optional configured first-release submission**, cost/authenticity boundaries and SDD observable source/worker/recovery/artifact contracts. **Not locked:** the exact API calls, OpenCode agent definitions, scheduling algorithms, framework versions, folder structures, or process layout. **Preferred but revisable:** Windows-first Electron/React/TypeScript shell, separately running Node/TypeScript agent, SQLite, local folders, Playwright plus supported Classroom APIs, specialist Python/CLI tools, Marginalia-inspired UX. **Open to coding agents:** exact framework versions, process/IPC details, DB layer, scheduling algorithms, model adapter implementation, file versioning, UI component library and implementation order. Change a preferred choice only if the replacement serves the same user outcomes materially better; record the reason in `docs/DECISIONS.md`, don't quietly shrink autonomy.

No new multi-week research or no-build competition is a prerequisite. Browser integration, free-cost, generated-file, read-only source access, configured school-write mock tests, destination receipts and restart checks are ordinary implementation work.
