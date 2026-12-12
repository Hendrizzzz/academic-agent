# Academic Agent

A Windows desktop app that completes academic work on its own, while the student stays in control.

> **Status:** in development, not ready for students. The local foundation works, but no real AI model has been run and
> Google Classroom is not connected. See [Build status](docs/BUILD_STATUS.md).

**Continuing this project?** Open the repository in your coding agent and say **"continue this project"**. The agent
starts at [START_HERE.md](START_HERE.md).

## Try the local desktop build

On Windows with Node 24.19.0, run `npm ci`, `npm run build`, and `npm run build:desktop` once from the repository root.
Run `npm start` to open the built app. Repeat both builds after changing the code.

Choose **Add assignment** to enter instructions, a due date and a rubric. Alternatively, select **Open inbox folder**
and put a UTF-8 `.txt` or `.md` file there (up to 32 KiB and 24,000 characters). The filename becomes the title.
Editing that file creates a new version. Removing the file leaves saved work intact. Closing the window leaves the
local engine running until it stops or its session expires.

The app saves assignments locally in **Waiting for a model**. Settings can store preferences and check CLI status.
Those checks do not send assignment content. Live drafting and Classroom access are unavailable.
The developer command `npm run smoke:codex` checks the current subscription without sending a prompt.
A blocked result exits with code 1. See [provider checks](docs/implementation/subscription-adapters.md).

## Planned capabilities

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

The engine runs separately, so work continues when the window is closed. The shared worker supports a gated
OpenCode path and a separate Codex test for a fixed synthetic report. Read the
[provider task](docs/implementation/tasks/P-01-ai-providers.md) for verification limits.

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
