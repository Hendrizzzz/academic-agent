# U-01: Convenient, redesigned app

**State:** Built; waiting for the owner's feedback on the screenshots. **Requested by:** the owner, 2026-12-10, who described the current interface as ugly and asked for an app
that is convenient to use. **Related:** milestone tasks M4-01 and M4-02; this brings their essential parts forward.

## Goal

A student who has never seen the app can install it, connect an AI provider and start a first assignment without help or
technical knowledge. The app should look calm, modern and finished.

## Problems to fix

| Today | Needed |
|---|---|
| Work is titled with internal IDs such as `synthetic-report-v1` | The assignment name, course and due date |
| File hashes and version IDs are prominent | Plain results first, with technical details in a collapsed section |
| "Free route", "Billing: Unknown" and similar terms on the home screen | One clear status, such as "Gemini is connected" or "Connect an AI to begin" |
| No way to add an assignment | An "Add assignment" button that accepts files, with drag and drop |
| No settings | A settings screen for AI providers and submission choices |
| One narrow column with bordered boxes | A designed layout with navigation and clear visual hierarchy |
| Check results appear as a raw list | A short summary, with problems first and details on request |

## Screens

1. **First run:** choose a main AI provider or "Other AI", see whether it is ready, then add an assignment. Every step can be skipped.
2. **Today:** what needs the student, what is ready and what is in progress, with upcoming deadlines always visible.
3. **Folio:** the document preview as the main focus, with Open file, Request changes and Pause close by.
4. **Upcoming:** the next seven days, including work with no known date.
5. **Settings:** turn providers on or off, set their order and test the connection. Choose how often to check for work (30 minutes by
   default). Confirm globally "My school/classes allow AI" (with optional per-class overrides). Submission stays on "Keep private"; other
   modes appear as unavailable until milestone 6.

Show when sources were last checked, with a "Check now" button. Enable the checking and class settings only when the engine supports them
(M2-01, M2-04 and milestone 3).

For submission choices, use this wording: "Keep private", "Ask me first", and "Automatic, for classes you choose, when Google Classroom
supports it". The rules behind these screens are in [DECISIONS section 8](../../DECISIONS.md#8-autonomy-class-ai-rules-and-checking-schedule-2026-12-10).

## Rules

- Show only real data. Never display invented progress, sample work as real results, or a provider as connected when it
  has not been checked.
- Every error says what happened and what to do next, in plain language.
- Support light and dark themes, keyboard use, visible focus, readable contrast, display scaling and narrow windows.
- Keep the existing renderer security: no direct file system or Node access, and no general-purpose request channel.
- Start with one small set of shared colors, spacing, type sizes and components. Add a UI library only if it clearly helps.

## Done when

- The existing desktop tests pass, including keyboard navigation.
- `tests/e2e/app-experience.test.ts` passes, including `first-run-to-queued-assignment`, `settings-persist-after-restart`,
  `no-internal-ids-on-main-screens`, `keyboard-only-core-flow` and `narrow-window-no-clipped-actions`.
- Screenshots of every screen, in both themes and with sample data only, are reviewed for clipping and contrast.
- The user running the project has seen the screenshots. Continue other work while waiting, and apply their feedback.

Build the layout, Today and Folio first. Connect the provider settings after P-01 steps 2 to 6 and the import flow after
P-01 step 7.

## Result (2026-12-11)

Built on branch `feat/p01-ai-providers`, in `apps/desktop/src`.

- **Layout:** a sidebar with "Add assignment", Today, Upcoming and Settings, and one status line at the bottom
  ("Connect an AI to begin", "Gemini is connected" and so on). It moves to the top in narrow windows.
- **First run** (`FirstRun.tsx`): pick Gemini (marked suggested), Claude, ChatGPT (Codex), OpenCode or Other AI; see whether it is
  ready; then add a first assignment. Both steps can be skipped.
- **Today** (`Today.tsx`): "Needs you", "Ready to look at" and "In progress", each item by assignment name, course and due date, with a
  plain reason when it waits. The next seven days are always visible on the side.
- **Folio** (`Folio.tsx`): the page preview is the main focus; Open file, Request changes, Pause and Cancel sit beside it. Checks show a
  one-line summary with problems first; version and hash are folded under "Technical details".
- **Upcoming** (`Upcoming.tsx`): the next seven days by day, past-due work, and work with no date.
- **Settings** (`Settings.tsx`): turn AIs on or off, order them, test the connection, choose who writes and who checks, allow paid
  use only with a spending limit, and add "Other AI" (web address or program). Checking Classroom and "My classes allow AI" are shown
  but disabled until milestones 2 and 3. Turning work in stays on "Keep private"; the other two choices are shown as a later version.
  Theme: match Windows, light or dark.
- **Add assignment** (`AddAssignment.tsx`): drag and drop or "Choose files", name, course and due date. Main writes the files to the
  engine's private inbox; the window never names a path.
- **Renderer security kept:** six new fixed channels with fixed argument shapes, no generic request, no Node in the window.
  The window's own preferences live in `<profile>-window`, never inside the engine's private folder.

Tests: `tests/e2e/app-experience.test.ts` (`first-run-to-queued-assignment`, `settings-persist-after-restart`,
`no-internal-ids-on-main-screens`, `keyboard-only-core-flow`, `narrow-window-no-clipped-actions`, `screens-in-both-themes`) and the
updated `tests/e2e/first-artifact.test.ts`. No test tests or prompts a real AI.

Two bugs found by these tests and fixed: the first-run screen closed as soon as an AI was chosen, and two quick clicks in Settings
could overwrite each other.

Screenshots of every screen in both themes, sample data only, are written to `test-results/screens/` by `screens-in-both-themes`.
