# Academic Agent

A Windows desktop app that completes academic work on its own, while the student stays in control.

> **Status:** in development, not ready for students. The local foundation works, but no real AI model has been run and
> Google Classroom is not connected. See [Build status](docs/BUILD_STATUS.md).

**Continuing this project?** Open the repository in your coding agent and say **"continue this project"**. The agent
starts at [START_HERE.md](START_HERE.md).

## What it does

| The student wants to | The app will |
|---|---|
| Know what is due | Find work across Classroom assignments, Stream posts and attached PDFs, and say what it could not check |
| Get work done without prompting | Plan, research, prepare, check and revise each task by itself |
| Receive usable files | Produce editable documents, slides, spreadsheets and code, checked against the rubric |
| Continue long projects | Keep files, context and progress across restarts and changes of AI model |
| Stay in control | Let them pause, correct, revise or take over at any time |
| Avoid extra costs | Never use a paid AI route without permission |

**Submission is separate and off by default.** Finished work stays private. The student can choose to approve each
submission, or allow automatic submission to specific destinations.

## How it is built

| Part | Technology | Location |
|---|---|---|
| Desktop app | Electron, React, TypeScript | `apps/desktop` |
| Background engine | Node.js, TypeScript, SQLite | `apps/agent` |
| Shared types | TypeScript | `packages/contracts` |
| Tests and developer tools | Node test runner, Playwright | `tests`, `tools` |

The engine runs separately, so work continues when the window is closed. The only AI worker today is OpenCode. Support
for any AI model, including Claude, Gemini and ChatGPT, is [planned as P-01](docs/implementation/tasks/P-01-ai-providers.md).

## Documentation

| Document | Purpose |
|---|---|
| [START_HERE.md](START_HERE.md) | Entry point for every coding agent, including setup |
| [AGENTS.md](AGENTS.md) | Project rules |
| [Build status](docs/BUILD_STATUS.md) | What works, known failures and the task queue |
| [Implementer handoff](docs/implementation/IMPLEMENTER_HANDOFF.md) | How to carry out and hand over a task |
| [Master plan](docs/implementation/MASTER_PLAN.md) | Milestones, dependencies and release criteria |
| [Decisions](docs/DECISIONS.md), [PRD](docs/PRD.md), [SDD](docs/SDD.md), [TDD](docs/TDD.md) | Locked specifications; only the owner changes them |
| [Repository policy](docs/REPOSITORY_POLICY.md) | Privacy rules |
| [Research handoff](docs/RESEARCH_HANDOFF.md) | Optional background research and how to use it |

## Privacy

Never commit credentials, school data, browser profiles or generated coursework. Runtime data stays outside the repository.
