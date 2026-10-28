# Inspected baseline and technical evidence

**Status: DRAFT — AWAITING INDEPENDENT REVIEW; P1, 2026-10-28.** This is planning evidence, not application completion.

## Repository facts

- Local authoritative checkout: `C:\Users\hendrizzzz\Documents\academic-agent`; origin `https://github.com/Hendrizzzz/academic-agent`.
- Starting branch `main`, clean, base commit `e38c603` (developer Superpowers integration). Planning branch: `codex/implementation-planning`.
- Tracked product content: `apps/agent/README.md`, `apps/desktop/README.md`, specifications, research handoff/policy documents and `tests/README.md`. No root package manifest, application source, lockfile, SQLite store or runnable app exists.
- Developer implementation exists at `tools/development/bootstrap-superpowers.mjs` and `tests/superpowers-bootstrap.test.mjs`; pinned upstream submodule v7.0.1 at `2ce8aa15d05bd57213e6f746f953aafb7ded7a8b`.
- No `.codegraph/` index exists; no index was created. Private research repository was not changed or broadly copied.
- [Issue #1](https://github.com/Hendrizzzz/academic-agent/issues/1) fetched through the connected GitHub tool: open; updated 2026-10-27T12:37:24Z; title “Build the first real autonomous academic agent: free OpenCode, browser workforce, scoped submission”. Its body includes independent free-only execution, supported browser workers, read-only source coverage, configured submission, and owner clarification of autonomous preparation and three separate submission modes.

## Commands actually run

Commands below are root-relative. In this environment shell commands are prefixed with `rtk`; `rtk proxy` preserves underlying output. Context-mode captured and filtered output. No model generation was invoked.

| Command | Observed result |
|---|---|
| `rtk git status --short --branch` | Clean `main...origin/main` before planning |
| `rtk git log -3 --oneline` | Base e38c603, preceded by a2314bf and e54fec2 |
| `rtk proxy node --version` | v24.19.0 |
| `rtk --version` | 0.48.0; RTK reports no global hook; no global hook was installed |
| `rtk proxy node tools/development/bootstrap-superpowers.mjs install` | Completed; vendor skill links became readable; no tracked change |
| `rtk proxy node tools/development/bootstrap-superpowers.mjs check` | “Checked 15 developer skill links”; reminder to verify harness loads using-superpowers |
| `rtk proxy node --test tests/superpowers-bootstrap.test.mjs` | Exit 1: 4 tests, 3 pass, 1 fail (details below) |
| `rtk proxy opencode --version` | v2.1.4 |
| `rtk proxy opencode --help` | Models command available; global auto flag exists but is not authorization to use it |
| `rtk proxy opencode models --help` | Lists models command; no refresh/verbose flags displayed |
| `rtk proxy opencode run --help` | `--model` expects provider/model#variant; `--agent`, `--format` choices default/json, `--file` and `--auto` displayed |
| `rtk proxy gh --version` | 2.100.0 |

Help output proves syntax advertisement only. It does not prove model entitlement, prices, effective configuration isolation, tool safety, attachments or successful execution. Do not run older example flags blindly. M1-02 must reconcile the installed implementation with current supported documentation.

## Existing test failure

`tests/superpowers-bootstrap.test.mjs:35` (“missing and wrong links fail verification”) fails at line 38 during fixture setup:

```text
Error: EPERM: operation not permitted, symlink
...\vendor\skills\using-superpowers -> ...\.agents\skills\systematic-debugging
at symlinkSync (node:fs:1938:11)
at TestContext.<anonymous> (.../tests/superpowers-bootstrap.test.mjs:38:3)
errno: -4048, code: EPERM, syscall: symlink
```

Other checks (readable/idempotent links; conflict safety; V1/V2 plugin config) passed. Likely Windows symlink privilege/fixture portability issue; root cause not fully diagnosed here. Bootstrap check succeeding is distinct from this fixture failure. M1-01 owns remediation/documentation; do not quietly skip it or claim all tests passed. Production runtime has not been tested at all.

## Skill activation evidence and limit

Read root AGENTS.md, repository development skill, DEVELOPMENT_WORKFLOW and tools/development README. After bootstrap, read pinned `using-superpowers`, its Codex adaptation reference, and `writing-plans` through local files. This uses the repository-authorized file fallback; native skill/plugin invocation is not available in this session's skill catalog and was not proven. User-directed package location, planner-only scope, separate implementer and designated independent reviewer override upstream defaults about execution handoff or plan location. No developer plugin was passed to student workers.

## Focused external check

Context.dev checked official documentation on 2026-10-28, request `cf576674-be95-4aeb-b3ac-6da3275ff814`. No private coursework was provided.

- [OpenCode V2 configuration](https://opencode.ai/v2/docs/config) documents model configuration, but primary selection alone supplies no proof that every hidden route is free. This plan requires installed-interface/config and call-route evidence rather than assuming a guarantee.
- [OpenCode V2 CLI](https://opencode.ai/v2/docs/cli) is a reference for M1-02; installed help differs from older examples in SDD §5.
- [Classroom turnIn](https://developers.google.com/workspace/classroom/reference/rest/v1/courses.courseWork.studentSubmissions/turnIn) imposes the Developer Console project association restriction. Account permission alone cannot prove arbitrary third-party turn-in support.

These checks establish limitations, not working integrations. No browser-chat unattended API, current free model, Classroom login, renderer, Electron build, optional Codex entitlement, source read or destination receipt was verified. They are explicit implementation proof obligations.

## Planning-package self-check

The planner checked all 13 package documents and 27 declared task IDs (M1: seven; M2–M6: four each). Programmatic checks found no undefined explicit task references, no missing relative-link targets and no omitted TDD acceptance IDs: all 57 are mapped in TRACEABILITY. Every document carries draft status. Milestone dependencies and shared interface names were checked for consistent usage; task steps identify proposed files, checks, acceptance and escalation.

This is internal consistency checking only, not independent approval or proof of application feasibility. The designated reviewer still needs to challenge assumptions and executability. The pinned `verification-before-completion` skill was also read through the file fallback for final evidence checking.
