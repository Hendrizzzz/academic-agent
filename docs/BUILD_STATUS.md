# Build status

**Last verified:** 2026-12-11. **Stage:** milestone 1 of 6; only the first real AI run (M1-07) is left. The history is in
[BUILD_HISTORY.md](BUILD_HISTORY.md).

## Summary

The app now does the whole job end to end with **simulated** AI: a student adds an assignment, the engine picks it up by itself,
plans it, writes it section by section with the AI the student chose, checks it and shows a previewed Word document. Students can
choose Claude, Gemini, ChatGPT (Codex), OpenCode or any other AI, alone or as backups. **No real AI has been run yet** (M1-07 needs
the person running the project to sign in), and Google Classroom is not connected.

## What works

| Area | State | Evidence |
|---|---|---|
| Background engine and storage | Working | Restart, crash recovery and duplicate-work protection are tested |
| Desktop app | Redesigned (U-01): first run, Today, Folio, Upcoming, Settings, add assignment | 13 desktop tests; screenshots in `test-results/screens/`; waiting for owner feedback |
| Word document creation and checks | Working | Rendered with real LibreOffice, using sample text |
| Rubric checks and safe publishing | Working | Tested with a simulated reviewer |
| Choosing AI providers (P-01) | Working with simulated AIs | Claude Code, Codex, Gemini CLI, OpenCode, Other AI (address or program); see the [task note](implementation/tasks/P-01-ai-providers.md) |
| Starting AI jobs | Working | The engine runs queued work on its own and switches AI when one stops |
| Adding an assignment | Working | Drag and drop or file picker; PDF, Word and text |
| Real AI run | **Not done** | M1-07; needs a signed-in provider |
| Google Classroom | Not started | Milestone 3 |
| Slides, spreadsheets, code projects | Not started | Milestone 4 |
| School submission | Not started | Milestone 6; off by default |

## Test results

Run on 2026-12-11 on branch `feat/p01-ai-providers` (commit `461c112`), Node 24.19.0:

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm run test:unit` | 110 of 110 pass |
| `npm run test:integration` | 151 of 151 pass, with the note below |
| `npm run test:e2e` | 13 of 13 pass |

All AI in these tests is simulated. No test sends anything to a real AI service.

**Open items**

- `crash-before-db-commit-reconciles` (`tests/integration/restart.test.ts`) failed twice out of four full integration runs on
  2026-12-11, each time taking over 60 seconds because the whole suite was running at once; its sample route is fresh for only one
  minute. It passes alone in about 15 seconds. Possible fix: give that test a longer-lived sample route.
- `engine-staging` failed once because a test engine left running by the desktop crash test kept `dist/engine` locked. Stopping
  that engine fixed it. The desktop crash test should make sure every engine it caused is stopped.
- The keyboard test failure from 2026-12-10 is fixed: Tab was pressed before the list loaded.

## Task queue

Work from the top and take the first task that is not blocked.

| Order | Task | State |
|---|---|---|
| 1 | [M1-07: First real AI run](implementation/tasks/M1-07.md) | Waiting: the person running the project picks a provider and signs in |
| 2 | [U-01](implementation/tasks/U-01-app-experience.md) feedback | Waiting: owner reviews the screenshots |
| 3 | Independent review of M1-02 to M1-07 and P-01 ([prompt 1](implementation/reviews/M1-02-03-codex-review-prompt.md), [prompt 2](implementation/reviews/M1-04-07-codex-review-prompt.md)) | Ready; use a different model family from the author |
| 4 | [Milestone 2: Continuous autonomous work](implementation/MILESTONES/02-autonomous-continuity.md) | Blocked by task 1 |
| 5 | Milestones [3](implementation/MILESTONES/03-sources-and-understanding.md), [4](implementation/MILESTONES/04-desktop-and-formats.md), [5](implementation/MILESTONES/05-supported-workforce.md) and [6](implementation/MILESTONES/06-submission-and-release.md) | Follow the [dependency table](implementation/MASTER_PLAN.md#dependency-graph-and-milestones) |

## Decisions and access needed

1. **A provider for the first real run (person running the project).** Claude Code is installed on the development computer; Gemini
   CLI and Codex are not. Google moved free Gemini CLI sign-in to Antigravity CLI in June 2026. They sign in themselves.
2. **Google Classroom (later).** Google sign-in for milestone 3, and a test course for milestone 6.

## Updating this file

Keep it short and current. Change a state only after running the check that proves it, and say when a result used
simulated AI. Put detailed evidence in the task note, not here.
