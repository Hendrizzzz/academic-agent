---
name: academic-agent-development
description: Use when starting, continuing or resuming any work in the Academic Agent repository, including implementation, bug fixes, testing, reviews, architecture changes and release preparation. Points to the current task and the project's working rules, and keeps coding tools separate from the student-facing app.
---

# Academic Agent development

This skill is for **building the app**. The app's own AI workers must never load it.

## Start

1. Read `START_HERE.md`, then follow its reading order and take the first unblocked task in `docs/BUILD_STATUS.md`.
2. Check whether your tool has the official [Superpowers](https://github.com/obra/superpowers) skills. If so, load `using-superpowers`
   and use the skills that fit the task. If not, continue without them. Never claim they are active unless they actually loaded.

## While working

- Treat the approved decisions as settled. Do not restart product research.
- Deliver small working changes. Write a failing test first, run it, and report what you observed.
- Separate simulated results from live ones.
- Keep school credentials, external writes, paid AI use and data-sharing rules under the app's control, not an AI worker's.
- Use helper agents only for independent, bounded work. In Claude Code, use Haiku only for helpers.
- Do not edit the locked specifications: `AGENTS.md` and `DECISIONS.md`, `PRD.md`, `SDD.md` and `TDD.md` in `docs/`. Propose changes in
  `docs/implementation/spec-change-requests/`.
- Do not build a library of academic skills yet.

## Finish

Update the task note and `docs/BUILD_STATUS.md` with verified results, commit, and continue to the next task. The full process is in
`docs/implementation/IMPLEMENTER_HANDOFF.md`.
