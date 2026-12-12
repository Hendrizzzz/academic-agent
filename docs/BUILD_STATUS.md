# Build status

**Last verified:** 2026-12-12. **Stage:** milestone 1 of 6, live proof pending. The history is in
[BUILD_HISTORY.md](BUILD_HISTORY.md).

## Summary

Students can add private assignments, watch a local inbox and save provider preferences.
The staged engine includes document preparation. A synthetic integration run went from
an inbox file through the queue to an editable, verified Word file. **No live model has
drafted an assignment.** Desktop coursework waits for a verified adapter. The Classroom
reader and storage work with fixtures. School sign-in is not connected.

## What works

| Area | State | Evidence |
|---|---|---|
| Background engine and storage | Working | Restart, crash recovery and duplicate-work protection are tested |
| Desktop app (Today and Folio) | Partial redesign | Today, Upcoming, Folio preview, revision controls and check details |
| Word document creation and checks | Working | Rendered with real LibreOffice, using sample text |
| Rubric checks and safe publishing | Working | Tested with a simulated reviewer |
| AI worker | Shared dispatcher, OpenCode and scoped Codex test route | Synthetic model responses only. Live Codex preflight returned PLAN_NOT_VERIFIED |
| Starting AI jobs from the app | Partial | Engine handles due order, pause, retry and document preparation. No approved live coursework binding |
| Adding an assignment | Working locally | Paste, choose or drop text, or use the watched Assignment Inbox |
| Choosing an AI provider | Preferences only | Ordered selection, writer/reviewer and limited CLI status probes |
| Google Classroom | Read-only API and SQLite integration tested with synthetic fixtures | [Coverage and gaps](implementation/classroom-source.md). OAuth and live scans remain open |
| Slides, spreadsheets, code projects | Not started | Milestone 4 |
| School submission | Not started | Milestone 6; off by default |

## Test results

Through 93ec6f4 on Windows, Node 24.19.0, 2026-12-12. Synthetic work, simulated AI and real LibreOffice rendering.

| Check | Result |
|---|---|
| Type checking and unit tests | Passed, 187 unit cases |
| Full serial integration | 154 passed with no skips, including all seven restart cases and staged engine checks |
| Desktop | 11 passed together, including keyboard entry, crash recovery and revision history |

The restart test now renews an expired test grant over the same snapshots before resuming.
Run integration and Electron suites separately because both rebuild dist/engine.

## Task queue

Work from the top and take the first task that is not blocked.

| Order | Task | State |
|---|---|---|
| 1 | Keyboard navigation | Fixed and verified |
| 2 | [P-01: Use any AI model](implementation/tasks/P-01-ai-providers.md) | In progress, [Codex preflight](implementation/subscription-adapters.md) implemented, live eligibility and other adapters open |
| 3 | [U-01: Convenient, redesigned app](implementation/tasks/U-01-app-experience.md) | In progress, local intake available, live setup and owner review pending |
| 4 | [M1-07: First real AI run](implementation/tasks/M1-07.md) | Blocked on verified subscription route |
| 5 | Independent review of M1-02 to M1-07 ([prompt 1](implementation/reviews/M1-02-03-codex-review-prompt.md), [prompt 2](implementation/reviews/M1-04-07-codex-review-prompt.md)) | Ready; use a different model family from the author |
| 6 | [Milestone 2: Continuous autonomous work](implementation/MILESTONES/02-autonomous-continuity.md) | [Automatic local preparation](implementation/tasks/M2-01.md) demonstrated with synthetic responses only |
| 7 | Milestones [3](implementation/MILESTONES/03-sources-and-understanding.md), [4](implementation/MILESTONES/04-desktop-and-formats.md), [5](implementation/MILESTONES/05-supported-workforce.md) and [6](implementation/MILESTONES/06-submission-and-release.md) | Follow the [dependency table](implementation/MASTER_PLAN.md#dependency-graph-and-milestones) |

## Decisions and access needed

1. Claude, Gemini and ChatGPT sign-ins reported. OpenCode excluded. See the
   [subscription route blocker](implementation/blockers/M1-07-subscription-route.md).
2. **Google Classroom (later).** Google sign-in for milestone 3, and a test course for milestone 6.

## Updating this file

Keep it short and current. Change a state only after running the check that proves it, and say when a result used
simulated AI. Put detailed evidence in the task note, not here.
