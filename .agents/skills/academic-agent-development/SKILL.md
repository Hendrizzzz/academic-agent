---
name: academic-agent-development
description: Use when starting or resuming implementation, architecture changes, bug fixing, testing, reviews, or release preparation in the Academic Agent repository. Loads the project's Superpowers-aware development workflow, verifies harness availability, and keeps coding skills separate from student-facing academic-agent runtime.
---

# Academic Agent development workflow

This skill applies to **coding this product**, not to academic assignment execution by the product.

## First actions for a coding agent

1. Read the root `AGENTS.md`, the actual work request/issue, `docs/BUILD_STATUS.md`, and existing code. Read only the relevant portions of `docs/DECISIONS.md`, `docs/PRD.md`, `docs/SDD.md`, `docs/TDD.md` and `docs/IMPLEMENTATION_HANDOFF.md`. Broader context is appropriate for first architecture implementation.
2. **Discover and use official [obra/superpowers](https://github.com/obra/superpowers) development skills** if installed in this coding harness. If available, load its `using-superpowers` entry skill or equivalent official activation, and use relevant planning, TDD, debugging, subagent and verification skills. Verify they actually load; do not claim vendor Superpowers was used merely because this repository skill exists.
3. If the official plugin is missing, consult `docs/DEVELOPMENT_WORKFLOW.md` for *harness-specific* installation. Installation can require developer action and must not silently add plugins or paid inference routes. In the meantime implement safely with normal focused planning, tests and verification; do not block coding on plugin setup.

## During implementation

- Treat the **already-approved** product decisions as the starting contract. Do not restart research or repeatedly request approval for settled choices. Use brainstorming/design skills for genuine newly discovered design uncertainty, proportionate to the task.
- Prioritize **runnable, incremental product slices** rather than design-only milestones. Write or adapt meaningful tests, run them, inspect actual files/results and report what you observed. Distinguish mocked proof from live integrations.
- Preserve the user's intended autonomy: proactive academic discovery, permitted full relevant-document handoff, browser-chat-preferred adaptive workers, standalone OpenCode free-only execution, durable context, genuine artifact quality, and separate default-off authorized submission.
- Keep the app's *execution* boundary intact: school credentials, external writes, paid inference and model data-sharing constraints are not delegated to agents. Developer Superpowers plugins must **never** leak into the shipped runtime's OpenCode config.
- Choose useful specialist workers/skills adaptively; no default standing swarm, rigid token ceiling or fixed test ceremony for trivial changes.
- After meaningful changes, update `docs/BUILD_STATUS.md` with commands and actual evidence, and `docs/DECISIONS.md` only if the chosen architecture materially changed.

## Future product skills are separate

The Academic Agent **will later support general academic and course-specific skills grounded in sourced, editable student/course/project memory**. No premature academic `SKILL.md` library, catalog, course rules or plugin runtime should be built as part of activating this coding-development skill.

For setup/installation/verification details, see `docs/DEVELOPMENT_WORKFLOW.md`.
