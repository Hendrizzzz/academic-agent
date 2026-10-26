# Coding Agent Instructions — Academic Agent

**Build the real application.** This is not a research task queue or a mock dashboard project. Read [docs/DECISIONS.md](docs/DECISIONS.md) and the assigned task/current code first. Use relevant portions of PRD, SDD and TDD when needed; broad first-architecture tasks can read them in full.

## Locked outcomes

- A premium autonomous academic assistant: reads authorized Classroom sources including Stream/PDFs, interprets changing requirements, researches and builds **actual editable local artifacts**, verifies substance, preserves semester context, resumes after restarts and **optionally submits eligible work when explicitly configured**.
- **Default routing prefers supported ChatGPT web-chat workers** with intelligent Sol-like lead / Luna-like browser-operator roles when useful, plus adaptive combinations of free OpenCode and optional enabled Codex. Worker identities, browser mechanisms and concurrency remain flexible. Dynamic, **OpenCode-free-only** end-to-end execution. Free status covers **all effective model routes** (primary, subagent, small/helper, maintenance/compaction and fallbacks), not just the visible main model. No silent paid calls. Codex is optional and only used when the student enables it.
- **School source discovery stays read-only. Configured opt-in submission is a first-release feature:** only a distinct trusted executor may attach/upload/Turn In to an eligible explicitly configured destination, after checking the account, final artifact/version/hash, school policy and a real destination receipt. Private/local remains default; never submit to an unconfigured destination or claim success without a receipt. Human participation and personal facts cannot be fabricated.
- **Standing document authority:** the user authorizes provision of all **relevant** assignment documents/rubrics/PDFs/attachments/drafts/prior work to permitted ChatGPT/browser, OpenCode or Codex workers without repeated per-file prompts; apply school/provider data rules, platform consent and exclusions for credentials or unrelated content.
- An accessible, beautiful **Today / Folio / Needs you / Upcoming** UI with real source evidence, deliverable previews, revision/takeover and clear blocked states.
- Quality-first **agentic intelligence with usage awareness**: ChatGPT browser workforce when supported, plus OpenCode native agents/subagents and sufficient relevant context, efficient reuse of unchanged work, adaptive specialist review when beneficial—not artificial one-agent/tiny-prompt rules.

## Design freedom

Preferred initial stack: Electron/React/TypeScript desktop; separately managed Node/TypeScript background process; SQLite and local files; supported Chrome/Brave/native browser-chat harness; direct OpenCode CLI/native agents; optional Codex; read-only Classroom sources and separately authorized submission methods. **These implementation means are changeable.** Product behavior and observable SDD contracts are binding. Don't build a second general agent framework, model gateway or elaborate multi-repo infrastructure without a real need.

## First meaningful implementation milestone

Run an **actual current free OpenCode model** on an authorized assignment packet, create a real editable file, check rubric and render/format, show it for review, preserve state through a restart/model disappearance, and demonstrate that no unapproved paid route or **unconfigured** school write occurs. Build a safe authorized test/mocked receipt path for first-release optional submission separately. If live school authentication is blocked, use clearly identified sanitized input and report that limit, not fake connected results.

Use [docs/BUILD_STATUS.md](docs/BUILD_STATUS.md) to record only genuine progress. Read [docs/RESEARCH_HANDOFF.md](docs/RESEARCH_HANDOFF.md) if project history matters. Consult individual files from the **private** research repo only for concrete technical questions; never paste its full confidential reconnaissance into unrelated contexts.
