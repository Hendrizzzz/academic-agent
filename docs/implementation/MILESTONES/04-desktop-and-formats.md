# M4 — Premium desktop, broader artifacts and Windows delivery

**Status: DRAFT — AWAITING INDEPENDENT REVIEW; P2.**

**Goal:** A calm accessible desktop exposes real work, deadlines, artifacts and control; representative additional formats and Windows installation preserve continuity.

**Architecture / stack:** Extend M1 Electron/React client/engine projections; reuse specialist generators/renderers; package after the useful slice works.

**Spec:** PRD P-02/04/05/08/10; SDD §§7–8; TDD UI-01–04, FILE-02/03, QUALITY-01/02, WINDOW-01/02, SECURITY-02.

## Starting conditions and review focus

M2 contracts and real desktop exist. Integrate M3 coverage as available; unavailable live source does not block local UX work. All paths are proposed extensions. Review focus: routine deadlines hidden by exceptions; dangerous renderer APIs; lost external edits; valid but unreadable/incorrect artifacts; install/restart corrupting user state.

## M4-01 — Today, Folio, Needs you and Upcoming

**Objective / prerequisites:** Render persisted state and ordinary deadlines with evidence; M2 and M3 projection fields.

**Files:** `apps/agent/src/transport/projections.ts`, `apps/desktop/src/{screens,components,styles}`, `tests/e2e/briefing.test.ts`, `tests/unit/upcoming.test.ts`.

**Interfaces:** Profile-scoped today/project/artifact/source queries; Upcoming preserves original due timezone, date-only and unknown semantics.

- [ ] Define compact read models for Today (Needs you, Ready to review, Changed, quiet real activity), Folio (requirements/sources/artifact/checks/history), Upcoming/Next 7 days, courses and multi-week dependencies. Expose all work without requiring worker-console management.
- [ ] Write UI tests backed by seeded real DB state: ordinary near-due work with no exceptions, private completed work, stale source, model unavailable, unknown deadline and project dependency. Routine obligations are immediately reachable from Today.
- [ ] Implement readable hierarchy, loading/empty/error states and current-source evidence. Use actual renders/previews, never stock thumbnails pretending to be results. Distinguish optional review, prepared local and genuinely submitted.
- [ ] Refresh/subscription reconnects read actual persisted state; preserve selected project and avoid fake progress. Show blocked/partial source freshness without noisy constant interruptions.
- [ ] Test keyboard-only navigation, visible focus, names/semantics, contrast and narrow windows. Inspect real Windows UI at normal/high display scaling with long titles; fix clipping and unreadable previews.

**Verification / acceptance:** UI/date/projection tests pass; actual app displays M1/M3 files and actual gaps. Keyboard reaches sources, files, revisions and Upcoming without hover-only controls.

**Security / escalation:** Escape untrusted content/restrict link handlers; no model/source HTML execution. Routine design choices remain autonomous.

**Downstream:** M4-02 controls, M5 capability views, M6 submission UI.

**Done when — M4-01 (P2):**

- Named proposed test: `tests/e2e/briefing.test.ts`; cases: `ordinary-upcoming-with-no-exceptions`, `unknown-date-visible`, `keyboard-folio-control`, `narrow-window-no-clipped-actions`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npm run test:e2e -- tests/e2e/briefing.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, Actual persisted preview/source IDs, keyboard/focus path and normal/high-DPI screenshots with private data excluded. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.

## M4-02 — Control, preferences and actionable blockers

**Objective / prerequisites:** Understandable pause/revision/takeover and independent modes; M4-01, M2-03/04.

**Files:** Desktop `controls/`, `preferences/`, `HumanAsk.tsx`, `History.tsx`, narrow IPC validators; `tests/e2e/control-flow.test.ts`.

**Interfaces:** `requestControl`, expected record versions, actual capability settings. Submission UI stays LOCAL_ONLY/disabled until M6 executor exists.

- [ ] Expose pause/resume, open/export, revision request, takeover/hand-back, requirement correction and ask response with history. Explain what waits, why and what independent work continues.
- [ ] Add Balanced default (supported-web preference), OpenCode-free-only and explicit Codex enablement. Persist choices; disabled routes cannot dispatch the next call. Show unavailable/unknown capabilities honestly.
- [ ] Separate preparation autonomy from submission policy. LOCAL_ONLY keeps private work autonomous. No compulsory “approve all drafts” queue; pre-M6 UI cannot activate unsupported mutations.
- [ ] Test stale commands, human edits during preview, lost IPC/reconnect, duplicate clicks, disabled Codex and unanswered asks. Optional review never blocks another job. Diagnostics show actionable redacted details.

**Verification / acceptance:** End-to-end control tests and actual-editor takeover/revision pass; files/history survive reconnect and settings take effect.

**Security / escalation:** Source/model cannot authorize a destination or shell command. Ask only for genuinely missing facts/permissions.

**Downstream:** M5 uses worker settings; M6 extends separate scoped policy.

**Done when — M4-02 (P2):**

- Named proposed test: `tests/e2e/control-flow.test.ts`; cases: `takeover-no-overwrite`, `stale-command-conflict`, `disabled-codex-not-dispatched`, `optional-review-does-not-block`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npm run test:e2e -- tests/e2e/control-flow.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, Actual editor revision/history, reconnect persistence, modes/asks and rejected stale command. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.

## M4-03 — Presentation, spreadsheet and coding deliverables

**Objective / prerequisites:** Real representative formats with native/substantive verification; M1 artifact interface, M2 lead.

**Files:** `apps/agent/src/artifacts/{pptx.ts,xlsx.ts,code.ts}`, type previews/checks, `tests/integration/artifact-formats.test.ts`, sanitized fixtures.

**Interfaces:** Existing candidate manifest, `verifyArtifact`, immutable publication; preserve editable sources and evidence.

- [ ] Select maintained free generators, renderers/recalculator and language toolchain on actual Windows environment. Pin after opening representative output. Do not assume an XLSX writer evaluates formulas or a PPTX parser proves readability.
- [ ] Create source-backed PPTX with claims/charts; render slides and inspect typography/overlap/readability. A deliberately overflowing slide must fail checks.
- [ ] Create XLSX with inputs/formula totals/chart; recalculate through a supported engine and independently assert expected numeric results. Inspect chart labels/layout. Formula errors/stale cached values cannot pass as correct calculations.
- [ ] Preserve coding output/source/build instructions. Selected execution boundary: opt-in Windows Sandbox on a supported edition with virtualization; never assume Home supports it or enable OS features without owner permission. Disable networking, clipboard and printer redirection; map only read-only input/toolchain plus a fresh disposable output folder, no host secrets/profiles/browser. Run tests/build inside the guest, capture results and validate untrusted outputs on reimport. Verify denied network and no host-file escape first; no custom general sandbox framework.
- [ ] Without approved/verified Sandbox, perform static parsing/linting only with trusted no-plugin/no-project-hook analyzers. No host npm install/build scripts/generated-code execution; compilation can execute hooks. Label CODE_EXECUTION_UNAVAILABLE and retain FILE-02 runnable-code acceptance as incomplete. Continue editable code/other formats without scoring static checks as execution. Broader boundary or scope reduction requires review/owner decision.
- [ ] Test unreadable slide, broken formula, unsupported recalculation, invalid code/dependency, false citation and locked file. Reuse existing revision/ownership/checkpoint paths. Actual worker-generated examples prove live creation; deterministic generator fixtures alone do not.

**Verification / acceptance:** Each type opens/renders/tests appropriately with located rubric evidence and negative examples rejected. Blocked format remains explicitly incomplete rather than silently removed.

**Escalation:** No free viable renderer/recalculator or unsafe code execution → bounded alternative review, never paid service fallback.

**Downstream:** M5 returned types and M6 policy allowlists use tested format support.

**Done when — M4-03 (P2):**

- Named proposed test: `tests/integration/artifact-formats.test.ts`; cases: `pptx-overlap-fails`, `xlsx-recalculated-total`, `sandbox-network-host-read-denied`, `no-sandbox-no-host-execution`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npx --no-install vitest run tests/integration/artifact-formats.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, Editable formats/renders/recalculated assertions; guest boundary/probe evidence or CODE_EXECUTION_UNAVAILABLE with unfulfilled executed-code criterion. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.

## M4-04 — Windows package, supervision and data lifecycle

**Objective / prerequisites:** Install/restart without losing user state; M4-01/02 and M1 recovery.

**Files:** `tools/package/`, packaging configuration, `apps/desktop/electron/{tray.ts,startup.ts}`, backup/migration runbook, `tests/integration/installed-lifecycle.test.ts`.

**Interfaces:** One engine/profile, explicit profile root/schema, safe shutdown/checkpoint and authenticated IPC.

- [ ] Package M1's pinned bundled Node 24/node:sqlite engine, fixed DPAPI helper and compatible Electron. Verify SQLite/WAL, private token/profile ACLs and binary provenance/licenses; no system-Node/Electron-ABI assumption. Exclude plugins/credentials/private data. No signing purchase required for local unsigned build; disclose OS prompts. LibreOffice is a detected owner-installed v1 prerequisite (registry/known paths/configured location), with per-run UserInstallation; missing renderer blocks checks. Bundling later requires separate distribution evaluation.
- [ ] Preserve M1 tray/window, singleton/token and explicit quit. Main/tray supervises with backoff while present; detached engine may continue if main dies but has no absent-main restart promise. Relaunch authenticates/attaches or restarts. Add opt-in login startup without silent re-enable or duplicate processes.
- [ ] Test backup/restore and migrations. Upgrade/reinstall preserves project folders; migration failure retains recoverable backup. Uninstall does not silently wipe user data. If profiles are supported, test isolated views/credentials; otherwise keep switching disabled and document single-profile scope.
- [ ] Install as ordinary Windows user; generate/reopen work, close window, kill engine, sign out/in or reboot with configured startup, reopen. Verify hashes/next action and no work claims while off. Test inaccessible profile, pipe conflict, orphan workers and packaged renderer security.

**Verification / acceptance:** Installed app reproduces useful source/import-to-artifact workflow and actual recovery. Record package hash, OS/tool versions, prerequisites, paths and recovery.

**Escalation / downstream:** Unsafe migration/data loss stops affected packaging action. M5/M6 use capabilities available to installed app, not assumed development-only connectors.

**Done when — M4-04 (P2):**

- Named proposed test: `tests/integration/installed-lifecycle.test.ts`; cases: `bundled-node-sqlite-works`, `window-close-persists`, `manual-main-death-engine-survives`, `upgrade-backup-restores`. All relevant positive/negative cases pass; a live-only case without authorization is recorded blocked, never passed by a mock.
- Proposed verification after M1-01 creates/validates local runners: `npx --no-install vitest run tests/integration/installed-lifecycle.test.ts` (exit 0 for deterministic cases). Validate test forwarding/runner compatibility before use; do not install packages implicitly or run live inference through this command. Use the task’s stated live/manual procedure separately.
- Evidence includes implementation/approved-plan commit, task ID, exact invocation/exit, Installed package/binary hash, prerequisite discovery, startup choice, actual Windows restart/restore and private-profile/IPC checks. Failing mandatory safety/readiness or missing required live proof keeps this task/milestone incomplete.


## Completion and handoff

Run targeted UI/accessibility/date/control, format and packaged lifecycle checks. Evidence includes non-private screenshots, actual artifacts/reports, preference persistence and backup/recovery. Next M5 verifies supported worker capabilities in the installed environment. Desktop-harness tools do not automatically ship with the application.
