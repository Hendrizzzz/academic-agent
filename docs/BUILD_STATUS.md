# Build status

**Last verified:** 2026-12-11. **Stage:** milestone 1 done; milestone 2 under way (M2-01 and M2-03 done, M2-04 partly done). The history is in
[BUILD_HISTORY.md](BUILD_HISTORY.md).

## Summary

The app does the whole job end to end: a student adds an assignment, the engine picks it up by itself, plans it, writes it section
by section with the AI the student chose, checks it and shows a previewed Word document. **On 2026-12-11 this ran with a real AI**
(Claude, on the owner's own plan): a practice essay came back prepared, 7 of 7 checks passed, no paid use, nothing submitted. Students
can choose Claude, Gemini, ChatGPT (Codex), OpenCode or any other AI, alone or as backups; only Claude has been run for real.
Google Classroom is not connected.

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
| Real AI run | **Passed** with Claude | [M1-07 note](implementation/tasks/M1-07.md); three bugs it found are fixed |
| Finding work by itself (M2-01) | Working with watched folders | Checks on start, on wake, every 30 minutes (or as chosen) and on "Check now"; unchanged checks use no AI; [task note](implementation/tasks/M2-01.md) |
| About you, AI rules, personal parts (M2-04) | Partly done | Writing preferences, "my school allows AI", sheet AI bans, planted tells, labelled samples for personal parts; [task note](implementation/tasks/M2-04.md) |
| Revisions, your edits, teacher changes (M2-03) | Working | Revisions follow your request and your edited file; edits during a revision win; changed sheets mark old work out of date; [task note](implementation/tasks/M2-03.md) |
| Google Classroom | Not started | Milestone 3; [field notes](implementation/research/classroom-access-field-notes.md) |
| Slides, spreadsheets, code projects | Not started | Milestone 4 |
| School submission | Not started | Milestone 6; off by default |

## Test results

Run on 2026-12-11 on branch `feat/p01-ai-providers`, Node 24.19.0:

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm run test:unit` | 111 of 111 pass |
| `npm run test:integration` | 168 of 168 pass |
| `npm run test:e2e` | 15 of 15 pass (1.3 minutes) |

All AI in these tests is simulated. No test sends anything to a real AI service. The real run is recorded separately in the M1-07 note.

**Open items**

- `crash-before-db-commit-reconciles` (`tests/integration/restart.test.ts`) failed twice out of four full integration runs on
  2026-12-11, each time taking over 60 seconds because the whole suite was running at once; its sample route is fresh for only one
  minute. It passes alone in about 15 seconds. Possible fix: give that test a longer-lived sample route.
- `engine-staging` also fails whenever the app is running from `dist/engine` (the files are in use); close the app first.
- Fixed 2026-12-11: the desktop crash test left an engine running and kept the test runner waiting 3 minutes; it now closes the
  app through Playwright and stops every engine it caused.
- The keyboard test failure from 2026-12-10 is fixed: Tab was pressed before the list loaded.

## Task queue

Work from the top and take the first task that is not blocked.

| Order | Task | State |
|---|---|---|
| 1 | [M1-07: First real AI run](implementation/tasks/M1-07.md) | Done with Claude |
| 2 | [U-01](implementation/tasks/U-01-app-experience.md) feedback | Waiting: owner reviews the screenshots |
| 3 | Independent review of M1-02 to M1-07 and P-01 ([prompt 1](implementation/reviews/M1-02-03-codex-review-prompt.md), [prompt 2](implementation/reviews/M1-04-07-codex-review-prompt.md)) | Ready; use a different model family from the author |
| 4 | [Milestone 2: Continuous autonomous work](implementation/MILESTONES/02-autonomous-continuity.md) | In progress: M2-01 and M2-03 done, M2-04 partly; M2-02 next |
| 5 | Milestones [3](implementation/MILESTONES/03-sources-and-understanding.md), [4](implementation/MILESTONES/04-desktop-and-formats.md), [5](implementation/MILESTONES/05-supported-workforce.md) and [6](implementation/MILESTONES/06-submission-and-release.md) | Follow the [dependency table](implementation/MASTER_PLAN.md#dependency-graph-and-milestones) |

## Decisions and access needed

1. **More real providers (optional).** Gemini CLI and Codex are not installed on the development computer. Google moved free Gemini
   CLI sign-in to Antigravity CLI in June 2026.
2. **Google Classroom (later).** Google sign-in for milestone 3, and a test course for milestone 6.

## Updating this file

Keep it short and current. Change a state only after running the check that proves it, and say when a result used
simulated AI. Put detailed evidence in the task note, not here.
