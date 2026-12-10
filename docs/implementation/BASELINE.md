# Inspected baseline and technical evidence

**Status: Released for implementation on 2026-10-29 (plan commit `99b47e9`).** Each section is attributed to its own run: P1 (planner), P2 (planner) and P3 (reviewer). **This is a historical record of the project before coding began.** It is not evidence of application completion; for the current state, see [BUILD_STATUS](../BUILD_STATUS.md).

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

Other checks (readable/idempotent links; conflict safety; V1/V2 plugin config) passed. Review identified fixture line 38's `dir` symlink versus production's win32 `junction`; P2 inspection confirms the mismatch. Developer Mode/admin is needed for the former, not the intended junction fixture. A separate developer-tooling fix/test is deferred outside this planner-only revision; M1 product work does not own it. Never skip it silently or claim the suite passed. Bootstrap link checks and application runtime proof remain distinct.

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

## P2 — actual review and focused re-verification

P1 review received from the user: Claude Code Opus 5.5, verdict REVISION REQUIRED, reviewed `66d321cfe466890014114e523c677fc13132745a`. Full original report is committed at `d0a849ab032ea8b602001781ff0e703f1cec7b8a` on local `review/66d321c-opus`; it was fast-forward preserved on the planning branch before P2 edits. It is review evidence, not approval. See [dispositions](reviews/66d321c-dispositions.md).

Read receiving-code-review and the pinned entry/planning skills. Native entries are now advertised in the Codex skill catalog; files were loaded successfully. No claim is made that a Claude plugin is active or that student runtime includes these tools. Context-mode remained unresponsive to the initial read probe; bounded Node REPL scripts captured/filter results locally instead. No inference/account/school mutation was performed.

### Independently observed during P2 (2026-10-28)

- Resolved actual binary through installed npm shim: `C:\Users\hendrizzzz\AppData\Roaming\npm\node_modules\@opencode\cli\bin\opencode.exe`; version v2.1.4. This fallback environment did not find the shim on PATH, so no PATH-based absence claim was made.
- `service status` was **stopped before and after all probes**. No bare run/models/debug-config client was invoked; no shared-service settings/start/stop were changed.
- `api --help` advertises private `--standalone` and explicit `--server`; `serve --help` advertises `--stdio`; `stats --help` advertises `--standalone`, `--cost` and `--json`. Help is syntax evidence, not working event/control semantics.
- Created a fresh temporary root and empty generated config; passed XDG_CONFIG_HOME, XDG_DATA_HOME, XDG_STATE_HOME, XDG_CACHE_HOME, OPENCODE_DB and OPENCODE_CONFIG/DIR explicitly using an environment without provider keys. Standalone `GET /api/config` returned only sources under that temporary config root. `/api/provider` returned `{location,data:[]}`; `/api/model` returned nine catalog entries even with zero providers. Catalog presence is therefore not connected-provider proof. `/api/agent` returned an empty data array, not proof hidden agents cannot execute.
- Repeated standalone metadata reads with the same private config but default existing data/state paths (read-only metadata comparison, not permitted runtime design): catalog returned 475 entries, all with cost arrays; 35 had every observed input/output/cache read/write tier zero. Provider response still had zero connected entries in this probe; no account entitlement/billing state was inferred. Default resolved to `openrouter/openai/gpt-6.1-terra-pro`, with positive input/output/cache tiers, independently reproducing the paid default. No credential values were printed.
- `/openapi.json` declares model.list/default, provider.list, agent.list/get, config.get, event.subscribe, session.permission.reply, session.switchModel and websearch.providers operations. Config schema advertises `agents`, per-agent `model`/`disabled`/permissions, and provider.use/tool.use/integration.use actions; costs contain tier/input/output/cache. These declarations do not prove hidden pinning, policy precedence, event audit completeness or safe abort/tree kill.
- `C:\Program Files\LibreOffice\program\soffice.exe` exists. It was not rendered/run during P2; availability/path alone does not prove format quality.

The reviewer's shared-service environment-ignore test, unrelated global MCP observation and hidden-agent behavioral claims are retained as **reviewer-verified**, not independently reproduced here: deliberately starting the shared service or executing global integrations was unnecessary. P2 forbids relying on that path and makes sentinel/effective-policy tests explicit M1 obligations. No global config sentinel was injected by the planner.

### Remaining executable M1 obligations

Prove hidden-agent pinning/disablement and every reachable selection before inference; private-server invocation/abort/permission/event semantics; path-scoped hard-policy behavior; system/Console policy precedence; connected runtime account/billing/data terms; DPAPI/IPC topology in selected packaged Node. Unknowns remain block conditions, not facts inferred from OpenAPI. No actual model or autonomous application proof exists yet.

### Focused official documentation checked for P2

- [OpenCode CLI](https://opencode.ai/v2/docs/cli), [policies](https://opencode.ai/v2/docs/policies), [agents](https://opencode.ai/v2/docs/agents): shared/private service, provider-level policy and maintenance-agent distinctions (Context.dev request `45e4be9b-4fd0-4783-8111-4829a76a4887`). Do not rely on that synthesized response's unrelated refresh-token summary; primary Google text below governs.
- [Google OAuth refresh-token expiration](https://developers.google.com/identity/protocols/oauth2#expiration): external Testing projects issue seven-day refresh tokens except basic-identity-only scopes (`e611d034-2260-411c-9766-d71a9c8b3bc4`). Do not generalize all OAuth tokens as seven-day or one-refresh-token-only.
- [Classroom modifyAttachments](https://developers.google.com/workspace/classroom/reference/rest/v1/courses.courseWork.studentSubmissions/modifyAttachments): project association constraint (`9592d350-bb69-47b5-b9a4-98c2f3ed6066`); [student submission fields](https://developers.google.com/workspace/classroom/reference/rest/v1/courses.courseWork.studentSubmissions) include association/state/history. Same-project controlled proof remains authorization-dependent, not a live capability claim.
- [Drive files](https://developers.google.com/workspace/drive/api/reference/rest/v3/files): md5Checksum applies to binary content, not converted native Google documents (`c1fa79d4-0997-4e62-8d4e-910ec6387d74`).
- [Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/): supported-edition/virtualization-dependent feature, not universal Home capability (`e14e7f49-6b71-427f-a6f1-1283a1a59019`). No OS feature was enabled.

Owner answer recorded in this chat: **Block real coursework until retention/training terms are verified**. Browser scope decision remains pending unless separately answered; no permission change is inferred.

## P3 — reviewer finalization checks (2026-10-28)

Run by Claude Code (Opus 5.5) on the owner's Windows 11 Pro machine, starting from P2 `1abc99e83b920eb9e2711a2bfbae9476f5bb1d38`.

**Scope:**
- Read-only checks and throwaway scripts in temp/scratch directories, using inert data only.
- No model inference, login, account or permission change, school access, package installation, or repository code change.
- The OpenCode shared service was `stopped` before and after every probe.
- Superpowers was **not** natively active in this Claude Code harness. The vendor skill files were consulted by direct read only.

| Check | Observed result | Plan consequence |
|---|---|---|
| `node --test` on a `.ts` test importing a `.ts` module that uses `node:sqlite` (WAL, reopen, CAS `UPDATE … WHERE seq=?`) | Pass on v24.19.0 through native type stripping, including inline `type` imports; `journal_mode` = `wal`; the second CAS with a stale value changed 0 rows | Decided runner for engine/contracts tests; erasable-syntax rule |
| Two Node `net.createServer().listen()` calls on one `\.\pipe\…` name | Second fails `EADDRINUSE`; the client still reaches the first server | "Successful listen owns the singleton" confirmed |
| DPAPI via `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe -NoProfile -NonInteractive -EncodedCommand <fixed script>`, payload over stdin | Protect → 246-byte blob without the plaintext; Unprotect round-trip exact; `LanguageMode` = `FullLanguage` | Concrete helper in CONTRACTS; Constrained Language Mode fails closed |
| `opencode api --standalone GET /openapi.json` with all XDG roots and `OPENCODE_DB` in an empty temp root (zero providers) | `Config.InfoEncoded` keys: `$schema, shell, model, default_agent, update, share, enterprise, username, permissions, policies, agents, snapshots, watcher, formatter, lsp, media, tool_output, mcp, compaction, skills, commands, instructions, references, websearch, plugins, worktree, warming, providers, experimental`. `Config.AgentEncoded`: `model, request, system, description, mode, hidden, color, steps, disabled, permissions`. `Config.ModelEncoded` includes `disabled` and `cost`. `Session.Message.Compaction.Completed` includes `model, cost, tokens`. `/api/agent` returned `data: []` | Config-surface table, catalog closure via model-level `disabled`, compaction auditability. All [schema] only; enforcement stays an M1-02 gate |
| `codex exec --help` (codex-cli 0.165.0) | Advertises `--model`, `--sandbox`, `--json`, `--output-schema`, `--ephemeral`, `--profile`, `-C` | M5-04 has a plausible non-API CLI route; entitlement unverified |
| Package consistency script (see final reconciliation) | All task IDs, prerequisite references, links and anchors resolve; dependency graph acyclic; 57/57 TDD IDs mapped; status lines consistent | Recorded in reconciliation |

**Carried forward from the P1 review (reviewer-observed on this machine):**
- The shared service ignored the caller's env overrides.
- The global config contained an unrelated MCP server.
- The implicit default was paid.

P2 independently reproduced the paid default and the private-config isolation. P3 did not restart the shared service.
