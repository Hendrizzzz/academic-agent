# U-01: Convenient, redesigned app

## Verification update 2026-12-12

b174cd0 adds plan-specific explanations for Codex sign-in checks. 93ec6f4 surfaces
school metadata and known gaps in Folio when the engine has stored them. Live sign-in
for Classroom and live drafting remain unavailable. Next verify enrollment and coverage
on an authorized account once the read capability is configured.

## Earlier notes


## Desktop intake checkpoint 2026-12-12

46f4a73 and 6325d03 added local assignment entry, file selection and drop, persisted
rubrics, course labels, due dates and provider preferences. At bb373e3 the private inbox also
imports text automatically. Today separates older versions, and an open Folio marks
a superseded assignment out of date. Settings stores provider priority, role choices,
the checking interval and the class AI confirmation. Only private submission is available.

Electron tests cover a first import, settings after restart, an observed change in an
open Folio and 75 reads across authenticated connection renewal. 7855abb adds keyboard-only entry,
checks for visible internal identifiers and verifies control bounds at 360 pixels. The
first screenshot showed a focus outline crossing the next action. The new clearance
assertion failed before the CSS correction and passed afterward. Light and dark
screenshots of Today, Folio, Add assignment and Settings were inspected with synthetic
input. Use the app-experience test to regenerate them under test-results.

Next connect the settings to a verified adapter when P-01 has an eligible route.
Provider setup, live preparation, Classroom source status, installation and owner feedback remain open.

## Earlier checkpoint 2026-12-12

In progress at 2791526. Today groups persisted work and shows deadlines for the next seven
calendar days plus undated assignments. The first import label is used when available.
Records without a label display “Untitled assignment”. No course name is inferred.
Folio prioritizes previews, sorts issues first and collapses technical details.
Navigation discards stale preview responses. The revision test now locates the visible
revision label per this brief's rule against internal identifiers.

All eight Electron cases through f548786 passed using synthetic content and real LibreOffice rendering.
Unit tests cover deadline boundaries and Folio disclosures. The 360px light and dark screenshots of Today and Folio were inspected and the control bounds passed. Owner feedback, setup, settings, source status and file import remain open.


**State:** In progress. **Requested by:** the owner, 2026-12-10, who described the current interface as ugly and asked for an app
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
