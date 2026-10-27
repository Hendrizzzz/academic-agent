# Academic Agent

### A proactive autonomous academic agent that completes real work without supervision.

**Windows-first · Local-first · ChatGPT-web-preferred · OpenCode-free-independent · Student-controlled**

The Academic Agent is a desktop application **to be built**: it discovers and understands authorized Google Classroom coursework—including requirements buried in Stream posts, attached guides and later updates—then plans, researches, drafts, codes, builds editable deliverables, checks the results and saves everything locally. It remembers semester-long projects and continues after interruptions.

The experience is designed around **the agent independently completing work while the computer and required services are running**, with finished artifacts, clear evidence and minimal interruption—not a chatbot waiting for instructions or a workflow requiring the student to approve each step. Think *Today → Folio → Upcoming*, with optional review and takeover.

> **Current status:** implementation starter, **not a working app**. The underlying research is complete; engineering has not yet produced a connected, runnable product.

## The product at a glance

| You want | What we are building |
|---|---|
| Know what actually needs doing | Source-aware work discovery across Classwork, Stream, PDFs and changes; visible coverage gaps |
| Make substantial progress automatically | An intelligent lead prefers supported ChatGPT web-chat workers, delegates via lightweight browser operators when available, and adaptively uses independent free OpenCode and optional Codex |
| Get real deliverables | Editable documents, presentations, spreadsheets, code and research artifacts, with substantive checks and **standing permission to supply relevant task documents to authorized AI workers** |
| Continue semester-long projects | Durable student/course/project context, artifact versions and recoverable checkpoints |
| Avoid unnecessary interaction | Beautiful, calm **Today / Folio / Needs you / Upcoming** interface; actionable exceptions, not endless logs |
| Keep control | Pause, correct, revise, take over and hand back; see how requirements were interpreted |

**Autonomy and submission are separate.** The agent independently discovers, plans, generates, verifies, improves and saves work **without needing routine student prompts or approvals**. **LOCAL_ONLY** is the default: auto-submit OFF, finished files stay private for optional review and manual turn-in. Enable **REVIEW_THEN_SUBMIT** to require your approval of the exact final file/destination before an eligible school write, or **AUTO_SUBMIT** for configured eligible destinations without per-task approval. First-release submission remains conditional on actual school/platform authorization and genuine receipts; unsupported destinations stay manual. Giving relevant source documents to permitted AI worker chats is independently authorized without repeated per-file prompts. No new paid APIs/hosting, unconfigured school writes, credential disclosure or fabricated student participation.

## Execution philosophy

- **Browser-chat-preferred adaptive agency.** A capable Sol-like planning lead may delegate to lightweight Luna-like operators that use supported Chrome/Brave/native browser tools to give prepared work to one or multiple ChatGPT chats and collect durable results. These are role preferences, not promises of available model/version or unrestricted headless chat automation.
- **Document authority.** When school/provider rules permit it, workers may receive complete relevant PDFs, rubrics, source materials, attachments, prior work and drafts without seeking routine per-document student approval. Never send irrelevant records or secrets; follow platform permission prompts.
- **Independent OpenCode route.** Free OpenCode models must still complete substantive academic tasks end-to-end without browser ChatGPT or Codex; browser-chat capability depends on supported authorized interfaces.
- **Free-only means all calls.** An eligible zero-charge model must be selected for the primary run **and** any inherited/overridden subagents, helper/maintenance/compaction and fallbacks. Models and free offers are dynamic.
- **Quality and usage together.** The lead agent uses sufficient relevant context, appropriate specialist help and adaptive verification. Avoid repeated processing of unchanged material, not useful reasoning.
- **Optional Codex.** Consume available plan allowance only when enabled and useful, not mechanically for every task.
- **State belongs to the student.** SQLite + local project folders are the preferred starting point; project facts and artifacts outlive sessions and model changes.
- **Academic skills grow from experience.** Reusable general academic methods and verified course-specific skills will be informed by the student's saved context, rubrics and feedback. The first implementation does **not** need an academic skill framework.

## Get oriented

**Start implementation:** [Issue #1 — Build the first real independent OpenCode workflow and browser/chat workforce](https://github.com/Hendrizzzz/academic-agent/issues/1). This is the single initial build milestone, not a permanent implementation plan.

**Coding implementers start at [AGENTS.md](AGENTS.md).** For the first substantial design/build task, read [Decisions](docs/DECISIONS.md), [Implementation handoff](docs/IMPLEMENTATION_HANDOFF.md), and the relevant [PRD](docs/PRD.md) / [SDD](docs/SDD.md) / [TDD](docs/TDD.md). Subsequent narrow tasks should load **only relevant sections**.

| Resource | Purpose |
|---|---|
| [AGENTS.md](AGENTS.md) | Concise instructions and non-negotiable outcomes |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Product contracts vs implementation freedom |
| [docs/PRD.md](docs/PRD.md) | What the student should experience |
| [docs/SDD.md](docs/SDD.md) | Observable system contracts and recommended architecture |
| [docs/TDD.md](docs/TDD.md) | Focused development checks, not a months-long test program |
| [docs/IMPLEMENTATION_HANDOFF.md](docs/IMPLEMENTATION_HANDOFF.md) | First honest end-to-end implementation goal |
| [docs/BUILD_STATUS.md](docs/BUILD_STATUS.md) | Evidence of what actually works |
| [docs/RESEARCH_HANDOFF.md](docs/RESEARCH_HANDOFF.md) | Sanitized lessons and research-reference pointers |

### Development workflow

Every coding agent should begin with [AGENTS.md](AGENTS.md) and load the **native [academic-agent-development skill](.agents/skills/academic-agent-development/SKILL.md)**; it checks for the official [Superpowers](https://github.com/obra/superpowers) plugin and applies an appropriately sized coding/test workflow. [Installation and verification](docs/DEVELOPMENT_WORKFLOW.md) depend on the actual coding harness. These are **developer tools**, not production academic skills or OpenCode runtime dependencies.


### Technical direction (preferred, not sacred)

A **thin Electron desktop shell + React/TypeScript UI**, separately managed **Node/TypeScript local background agent**, **SQLite + local project folders**, supported **ChatGPT browser-chat workers** through authorized browser/work tools, direct **OpenCode CLI** with dynamic eligible-free model discovery, optional **Codex CLI**, authorized **read-only source acquisition** and a **separate configured school submission executor**, and existing tools for generating/verifying documents, slides, spreadsheets and code.

Implementers are free to change internals when concrete evidence supports a better method **without weakening the locked outcomes**. No OmniRoute/9Router, model gateway, vector-memory service, standing agent swarm, or elaborate monorepo is required.

## Repository boundaries

This is the **application repository**. The historical research workspace is a separate private repo:
[academic-agent-research](https://github.com/Hendrizzzz/academic-agent-research).

The app repository intentionally excludes the raw private Classroom reconnaissance, 316 reports, research prompts and experimental archives. Refer to the sanitized [research handoff](docs/RESEARCH_HANDOFF.md), and consult individual historical reports only when they answer a concrete development question.

**Privacy:** keep project files, credentials, school data, browser profiles, generated coursework and caches out of Git. `.gitignore` is only the first layer; use scoped tools and deliberate packaging.
