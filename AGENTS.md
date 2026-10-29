# Coding Agent Instructions — Academic Agent

**Build the real application.** This is not a research task queue or a mock dashboard project. Read [docs/DECISIONS.md](docs/DECISIONS.md) and the assigned task/current code first. Use relevant portions of PRD, SDD and TDD when needed; broad first-architecture tasks can read them in full.

## Start here — developer skill activation

**For every new or resumed coding task, first load [`academic-agent-development`](.agents/skills/academic-agent-development/SKILL.md).** Codex and supported OpenCode versions discover this repository-local `.agents/skills/.../SKILL.md` using their native skill systems. Invoke it through the harness's skill tool; if the harness cannot load project skills, read the file directly before editing code.

That skill checks whether the **official obra/superpowers** coding plugin is actually installed in the current *development* harness. When available, load the upstream `using-superpowers` entry (or the installed plugin's equivalent) and appropriate skills; when absent, follow [development setup](docs/DEVELOPMENT_WORKFLOW.md), report the missing integration honestly, and continue focused implementation/testing. **Repository skill discovery is not proof that an external plugin is installed or that every AI client auto-invokes it.** The orchestrator should verify activation at session start.


## Frozen specifications — owner-only

**[docs/PRD.md](docs/PRD.md), [docs/SDD.md](docs/SDD.md), [docs/TDD.md](docs/TDD.md), [docs/DECISIONS.md](docs/DECISIONS.md) and this AGENTS.md are read-only for every coding agent and helper.** Only the owner changes them. This includes typo fixes, "clarifications" and reformatting.

- If implementation shows a spec is wrong, ambiguous or in conflict, do not edit it and do not silently work around it. Write a proposal in [docs/implementation/spec-change-requests/](docs/implementation/spec-change-requests/README.md), raise it through BLOCKER_PROTOCOL and continue unaffected work.
- [docs/SPEC_FREEZE.json](docs/SPEC_FREEZE.json) records the approved content hash of each frozen file. `npm run test:unit` and the pre-commit hook fail when a frozen file differs. Never edit the manifest, never bypass the hook (`--no-verify`) and never set `SPEC_CHANGE_APPROVED_BY_OWNER`; those are owner actions.
- Plan files under `docs/implementation/` stay editable under BLOCKER_PROTOCOL change control.

## Locked outcomes

- A premium **proactive autonomous academic agent, not a prompt-by-prompt assistant**: independently discovers authorized Classroom work including Stream/PDFs, interprets changing requirements, plans/delegates/researches/builds **actual editable local artifacts**, checks/revises, preserves semester context and resumes after restarts. Do not require the student to initiate each task or review every deliverable; only genuine blockers or **their own configured submission/review policy** interrupt. Optionally submit eligible work when explicitly configured.
- **Default routing prefers supported ChatGPT web-chat workers** with intelligent Sol-like lead / Luna-like browser-operator roles when useful, plus adaptive combinations of free OpenCode and optional enabled Codex. Worker identities, browser mechanisms and concurrency remain flexible. Dynamic, **OpenCode-free-only** end-to-end execution. Free status covers **all effective model routes** (primary, subagent, small/helper, maintenance/compaction and fallbacks), not just the visible main model. No silent paid calls. Codex is optional and only used when the student enables it.
- **School source discovery stays read-only. Submission is separate from agent autonomy:** **LOCAL_ONLY** (default; auto-submit OFF) keeps autonomous work private for optional review/manual turn-in; **REVIEW_THEN_SUBMIT** lets the agent finish independently, then asks approval of the exact file/destination before the school write; **AUTO_SUBMIT** enables a trusted executor to submit without routine per-task approval only for previously configured eligible destinations and verified final artifacts. Account, course, group role, file/version/hash, teacher policy and genuine destination receipt must be checked; general AI workers never gain arbitrary school-write powers. Human participation and personal facts cannot be fabricated.
- **Standing document authority:** the user authorizes provision of all **relevant** assignment documents/rubrics/PDFs/attachments/drafts/prior work to permitted ChatGPT/browser, OpenCode or Codex workers without repeated per-file prompts; apply school/provider data rules, platform consent and exclusions for credentials or unrelated content.
- An accessible, beautiful **Today / Folio / Needs you / Upcoming** UI with real source evidence, deliverable previews, revision/takeover and clear blocked states.
- Quality-first **agentic intelligence with usage awareness**: ChatGPT browser workforce when supported, plus OpenCode native agents/subagents and sufficient relevant context, efficient reuse of unchanged work, adaptive specialist review when beneficial—not artificial one-agent/tiny-prompt rules.

## Design freedom

Preferred initial stack: Electron/React/TypeScript desktop; separately managed Node/TypeScript background process; SQLite and local files; supported Chrome/Brave/native browser-chat harness; direct OpenCode CLI/native agents; optional Codex; read-only Classroom sources and separately authorized submission methods. **These implementation means are changeable.** Product behavior and observable SDD contracts are binding. Don't build a second general agent framework, model gateway or elaborate multi-repo infrastructure without a real need.

## Development workflow (separate from product runtime)

The repository-local [development skill](.agents/skills/academic-agent-development/SKILL.md) is the **actual discoverable entry point**; [docs/DEVELOPMENT_WORKFLOW.md](docs/DEVELOPMENT_WORKFLOW.md) documents external [obra/superpowers](https://github.com/obra/superpowers) installation, validation and isolation. Use relevant real Superpowers skills *when installed* and keep already-approved architecture settled. Don't block coding or claim vendor-plugin execution when only this local skill was loaded.

**Product academic skills are future capabilities, not this development plugin.** The app will eventually use general academic skills and course-specific skills grounded in student/course/project memory, but do not build that library now. Never inject Superpowers or arbitrary coding plugins into the OpenCode runtime executing student coursework; developer harness tooling and product worker configuration must remain separate.


## First meaningful implementation milestone

Run an **actual current free OpenCode model** on an authorized assignment packet, create a real editable file, check rubric and render/format, show it for review, preserve state through a restart/model disappearance, and demonstrate that no unapproved paid route or **unconfigured** school write occurs. Build a safe authorized test/mocked receipt path for first-release optional submission separately. If live school authentication is blocked, use clearly identified sanitized input and report that limit, not fake connected results.

Use [docs/BUILD_STATUS.md](docs/BUILD_STATUS.md) to record only genuine progress. Read [docs/RESEARCH_HANDOFF.md](docs/RESEARCH_HANDOFF.md) if project history matters. Consult individual files from the **private** research repo only for concrete technical questions; never paste its full confidential reconnaissance into unrelated contexts.

## Official pinned Superpowers integration

The official `obra/superpowers` repository is pinned as a **developer-only Git submodule**. On a developer checkout with Git and Node.js, run `node tools/development/bootstrap-superpowers.mjs install`, then `node tools/development/bootstrap-superpowers.mjs check`; restart the coding harness and invoke `using-superpowers`. For developer OpenCode V1/V2 use `node tools/development/bootstrap-superpowers.mjs opencode`. Follow [the installation instructions](tools/development/README.md). A Git submodule pointer or link check does not prove the developer's actual harness activated the vendor plugin. Do not use the developer launcher, skills or config to start student coursework workers.
