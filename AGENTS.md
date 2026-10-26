# Coding Agent Instructions — Academic Agent

**Build the real application.** This is not a research task queue or a mock dashboard project. Read [docs/DECISIONS.md](docs/DECISIONS.md) and the assigned task/current code first. Use relevant portions of PRD, SDD and TDD when needed; broad first-architecture tasks can read them in full.

## Locked outcomes

- A premium autonomous **coursework preparation** assistant: reads authorized Classroom sources including Stream/PDFs, interprets changing requirements, researches and builds **actual editable local artifacts**, verifies substance, preserves semester context and resumes after restarts.
- Dynamic, **OpenCode-free-only** end-to-end execution. Free status covers **all effective model routes** (primary, subagent, small/helper, maintenance/compaction and fallbacks), not just the visible main model. No silent paid calls. Codex is optional and only used when the student enables it.
- **Read-only school integration; no automated attaching, uploading, Turn In, external submission or posting.** Genuine human participation and personal evidence may not be fabricated. Protect school data and credentials.
- An accessible, beautiful **Today / Folio / Needs you / Upcoming** UI with real source evidence, deliverable previews, revision/takeover and clear blocked states.
- Quality-first **agentic intelligence with usage awareness**: OpenCode native agents/subagents and sufficient relevant context, efficient reuse of unchanged work, adaptive specialist review when beneficial—not artificial one-agent/tiny-prompt rules.

## Design freedom

Preferred initial stack: Electron/React/TypeScript desktop; separately managed Node/TypeScript background process; SQLite and local files; direct OpenCode CLI/native agents; optional Codex; read-only Classroom API/browser access. **These implementation means are changeable.** Product behavior and observable SDD contracts are binding. Don't build a second general agent framework, model gateway or elaborate multi-repo infrastructure without a real need.

## First meaningful implementation milestone

Run an **actual current free OpenCode model** on an authorized assignment packet, create a real editable file, check rubric and render/format, show it for review, preserve state through a restart/model disappearance, and demonstrate that no unapproved paid route or school write occurs. If live school authentication is blocked, use clearly identified sanitized input and report that limit, not fake connected results.

Use [docs/BUILD_STATUS.md](docs/BUILD_STATUS.md) to record only genuine progress. Read [docs/RESEARCH_HANDOFF.md](docs/RESEARCH_HANDOFF.md) if project history matters. Consult individual files from the **private** research repo only for concrete technical questions; never paste its full confidential reconnaissance into unrelated contexts.
