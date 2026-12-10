# Build status

**Last verified:** 2026-12-10. **Stage:** milestone 1 of 6, nearly complete. The history is in
[BUILD_HISTORY.md](BUILD_HISTORY.md).

## Summary

The local foundation works: the app opens, stores work, survives restarts, and turns drafted text into a checked Word
document with a page preview. **It cannot do real schoolwork yet.** No real AI model has been run, nothing in the app
starts an AI job, students cannot add an assignment, and Google Classroom is not connected.

## What works

| Area | State | Evidence |
|---|---|---|
| Background engine and storage | Working | Restart, crash recovery and duplicate-work protection are tested |
| Desktop app (Today and Folio) | Working, needs a redesign | Opens real saved work and previews; see U-01 |
| Word document creation and checks | Working | Rendered with real LibreOffice, using sample text |
| Rubric checks and safe publishing | Working | Tested with a simulated reviewer |
| AI worker | Built for OpenCode only | Tested with simulated replies; **never run against a real model** |
| Starting AI jobs from the app | Missing | Only `tools/smoke/free-artifact.ts` calls the document pipeline |
| Adding an assignment | Missing | No import screen or watched folder |
| Choosing an AI provider | Missing | No settings screen; see P-01 |
| Google Classroom | Not started | Milestone 3 |
| Slides, spreadsheets, code projects | Not started | Milestone 4 |
| School submission | Not started | Milestone 6; off by default |

## Test results

Run on 2026-12-10 from a fresh clone of commit `16f716d`:

| Check | Result |
|---|---|
| `npm ci`, `npm run typecheck` | Pass |
| `npm run test:unit` | 98 of 98 pass |
| `npm run test:integration` | 135 of 135 pass |
| `npm run test:e2e` | **6 of 7 pass** |

**Known failures**

- `keyboard-navigation-and-narrow-renderer-surface` in `tests/e2e/first-artifact.test.ts` failed in all four runs: after
  two Tab presses the work item is not focused. The cause is not known. It passed when last recorded on 2026-11-01.
- `tests/superpowers-bootstrap.test.mjs` had one Windows permission failure (EPERM) when last recorded. It covers
  developer tooling, not the app, and was not rerun on 2026-12-10.

## Task queue

Work from the top and take the first task that is not blocked.

| Order | Task | State |
|---|---|---|
| 1 | Find and fix the failing keyboard test. No separate brief; see "Known failures" above | Ready |
| 2 | [P-01: Swappable AI providers](implementation/tasks/P-01-ai-providers.md) | Ready: start now and do all six steps. Only changes to the default provider and cost rules wait for decision 1 |
| 3 | [U-01: Convenient, redesigned app](implementation/tasks/U-01-app-experience.md) | Ready; connect the provider screen after P-01 |
| 4 | [M1-07: First real AI run](implementation/tasks/M1-07.md) | Blocked: needs a connected provider |
| 5 | Independent review of M1-02 to M1-07 ([prompt 1](implementation/reviews/M1-02-03-codex-review-prompt.md), [prompt 2](implementation/reviews/M1-04-07-codex-review-prompt.md)) | Ready; use a different model family from the author |
| 6 | [Milestone 2: Continuous autonomous work](implementation/MILESTONES/02-autonomous-continuity.md) | Blocked by task 4 |
| 7 | Milestones [3](implementation/MILESTONES/03-sources-and-understanding.md), [4](implementation/MILESTONES/04-desktop-and-formats.md), [5](implementation/MILESTONES/05-supported-workforce.md) and [6](implementation/MILESTONES/06-submission-and-release.md) | Follow the [dependency table](implementation/MASTER_PLAN.md#dependency-graph-and-milestones) |

## Decisions and access needed

1. **AI provider policy (owner).** Approve or reject the
   [provider choice request](implementation/spec-change-requests/2026-12-10-ai-provider-choice.md).
2. **A provider for the first real run (person running the project).** They sign in themselves.
   For the existing OpenCode route, follow the [live run guide](implementation/LIVE_RUN_RUNBOOK.md).
3. **Google Classroom (later).** Google sign-in for milestone 3, and a test course for milestone 6.

## Updating this file

Keep it short and current. Change a state only after running the check that proves it, and say when a result used
simulated AI. Put detailed evidence in the task note, not here.
