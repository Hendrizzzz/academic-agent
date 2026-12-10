# Requirements, task ownership and proof map

**Status: Released for implementation on 2026-10-29 (plan commit `99b47e9`).** References are exact named requirements/sections in the existing documents. Task IDs resolve to headings in the [milestone plans](MASTER_PLAN.md#dependency-graph-and-milestones). This is planned coverage, not a pass report. M6-04 records actual results per acceptance ID.

> **Provider update (2026-12-10):** [DECISIONS section 7](../DECISIONS.md#7-ai-provider-choice-2026-12-10) overrides any text below that prefers
> ChatGPT web chat or requires OpenCode. Any capable provider the student enables may do the work. OpenCode-specific checks apply only when
> OpenCode is used.

## Product and architecture coverage

| Source | Owning tasks | Required observable evidence |
|---|---|---|
| DECISIONS §§1–4, decision tiers | All; M1-02/03, M2-01, M5-03, M6-01 | No paid/unconfigured write path, one provider sufficient alone, autonomous preparation, scoped submission |
| DECISIONS §7 AI provider choice | P-01, U-01, M1-07, M4-02, M5-01–04 | Any enabled provider, student order, fallback, opt-in paid use with a limit |
| DECISIONS §8 autonomy and class rules | U-01, M2-01/04, M3-03, M4-02, M6-01/02 | 30-minute default schedule, AI-allowed setting, labeled samples, automatic submission of completed work |
| DECISIONS §6, standing document authority / planned skills | M1-03/05, M2-02/04, M5-02/03 | Complete relevant context, adaptive native lead, real quality, no premature skills registry |
| PRD P-01 | M3-01–04 | Formal/Stream/PDF evidence, per-surface identity/coverage, changed-source run |
| PRD P-02 | M1-03–07, M2-01/02, M4-03 | Actual substantive editable files and rubric/render/type-specific checks; unattended work |
| PRD P-03 | M0-01, M1-02/03/07, M5-03/04 | Live discovery/effective-route proof, model loss/recovery, no unapproved cost |
| PRD P-04 | M1-01/07, M2-01–03, M4-04 | Restart/checkpoint/file preservation; window-independent engine |
| PRD P-05 | M1-06, M4-01/02/04 | Actual Today/Folio/Needs you/Upcoming, keyboard/control/installed app |
| PRD P-06 | M6-01–04 | Three modes, exact approval, narrow executor, current-version receipt/reconciliation |
| PRD P-07 | M2-04, M3-03, M6-01 | Real human asks, teacher-policy limits, no invented participation |
| PRD P-08 | M1-02/03/07, M3-01, M5-01/04, M6-03 | ₱0 extra spend, least privilege, honest waits, safe failures |
| PRD P-09 | M2-01/02/04, M5-03 | Adaptive native strategy, unchanged-result reuse, meaningful extra review |
| PRD P-09A | M0-03, M1-03, M5-01–04 | Supported permitted provider handoff/result, full relevant docs, honest fallback |
| PRD P-10 | M2-02/04 | Sourced editable/reversible student→course→project context |
| PRD §3; TDD §3; root AGENTS first milestone | M1-01–07 | Real file from an enabled provider, actual desktop, checks, recovery, no unconfigured writes |
| SDD §2 module responsibilities | CONTRACTS; M1-01/03/06, M3-01, M5-01/02, M6-01 | Tested trust/data/process boundaries, not merely a diagram |
| SDD §3 durable conceptual contracts | M1-01, M2-01–04, M3-01–03, M6-01–03 | Persistent identities/revisions/attempts, current files/evidence |
| SDD §4 execution lifecycle | M1-03–07, M2-01–04, M6-01–03 | Source→work→checks→private output; submission independent |
| SDD §5 and §5A | M1-02/03/07, M2-02, M5-03/04 | Installed-version eligibility, native agents, sufficient context and adaptive effort |
| SDD §6 source/browser/submission/personalization boundaries | M1-03, M2-04, M3-01–03, M5-01–04, M6-01–03 | Separate grants/secrets/roles, policy-aware egress and exact remote evidence |
| SDD §7 | M4-01/02 | Calm real-state UI, ordinary deadlines, optional review and takeover |
| SDD §8 | M1-01/06/07, M4-04 | Local secure transport, actual Windows process/restart/install evidence |
| SDD §9; IMPLEMENTATION_HANDOFF Engineer's discretion | BLOCKER_PROTOCOL; IMPLEMENTER_HANDOFF | Ordinary decisions remain free; material deviations reviewed without restarting product discovery |

## Exact TDD acceptance IDs

Each row names the primary implementation owner; M6-04 reruns/collects the integrated result. “Live” requires an authorized actual environment, never a fixture standing in for connectivity.

| ID | Task owner(s) | Proof / negative condition |
|---|---|---|
| OC-01 | M1-02/07 | Supported installed catalog refresh and changed-model fixture/live discovery |
| OC-02 | M1-02 | Missing/nonzero/conflicting price rejected |
| OC-03 | M1-07, M5-03 | Real substantive output from one provider alone; no other provider required |
| OC-04 | M1-07 | Removed/rate-limited model preserves checkpoint and refreshes or waits |
| OC-05 | M1-02/07 | Empty eligible catalog waits, never paid fallback |
| OC-06 | M1-02/03 | Wrong account/modality/tool eligibility fails or permitted extraction path |
| OC-07 | M1-03/07 | Killed native worker resumes fresh/different eligible session |
| OC-08 | M1-02/03 | Every effective hidden/helper/subagent route preventatively pinned/disabled or blocked; every price tier, account exposure, private policy and detective audit distinguished |
| OC-09 | M1-02 | Installed-version help/schema mismatch handled explicitly |
| OC-10 | M2-02 | Native planning/research/specialist delegation with persisted results |
| WEB-01 | M5-01/02 | Actual document→editable-result roundtrip with an enabled provider, or open live blocker |
| WEB-02 | M0-03, M5-01/03 | Denied/expired/unsupported provider falls back honestly |
| WEB-03 | M1-03, M5-02 | Full relevant packet under standing authority without routine file prompts |
| WEB-04 | M1-03, M5-02 | Unrelated/secret identifiers excluded; relevant rubric retained |
| COST-01 | M1-02/07 | Paid inherited default/fallback cannot invoke |
| COST-02 | M1-07, M5-03/04 | Disabled Codex/OpenCode-only dispatch prohibition |
| AGENT-01 | M1-03, M2-02 | Complete complex rubric/prior artifact context available |
| AGENT-02 | M2-01, M3-02 | Unchanged polling/hash paths use no inference |
| AGENT-03 | M2-02, M5-03 | Useful delegation/review permitted with results preserved |
| AGENT-04 | M5-04 | Enabled justified Codex possible; disabled path denied; usage honest |
| AGENT-05 | M2-02, M1-05 | Nonprogress stop without universal two-revision cap |
| SOURCE-01 | M3-02/04 | Classwork/Stream same identity, multiple observations |
| SOURCE-02 | M3-02/03/04 | Stream-only obligation labeled inferred/uncertain destination |
| SOURCE-03 | M3-02/03 | PDF page-backed milestones/dependencies |
| SOURCE-04 | M3-03 | Conflicting statuses retained; local file not external submission |
| SOURCE-05 | M0-02, M3-01/04 | Account/403/404/pagination/cache/browser failure remains partial/blocked |
| SOURCE-06 | M3-01/04 | Authorized alternate/import path explicitly labeled |
| SOURCE-07 | M2-03, M3-03/04 | Teacher change creates revision and scoped stale output |
| HUMAN-01 | M2-04, M3-03 | Full draft with labeled samples and empty slots for real evidence, never fabricated (DECISIONS §8) |
| POLICY-01 | M2-04, M3-03 | Restriction followed unless the student confirmed that AI is allowed (DECISIONS §8) |
| FILE-01 | M1-04/07 | Real editable DOCX opens/renders with rubric evidence |
| FILE-02 | M4-03 | PPTX renders, XLSX recalculates, code behavior tests |
| FILE-03 | M2-03, M4-02 | Targeted new version retains prior artifact |
| QUALITY-01 | M1-05, M4-03 | Located rubric/fact/reference/calculation checks, honest unknowns |
| QUALITY-02 | M1-04/05, M4-03 | Readability/overlap failure detected despite valid format |
| CONTEXT-01 | M2-04 | Sourced feedback changes later behavior and can be undone |
| CONTEXT-02 | M1-03, M2-02/04 | Full relevant rubric/history retrievable without arbitrary tiny cap |
| MEMORY-01 | M1-01/07, M2-01 | Worker/engine death resumes durable next safe step |
| MEMORY-02 | M1-07, M2-02 | Lost chat replaced using saved facts/files |
| WINDOW-01 | M1-06/07, M4-04 | Close UI, actual engine continues |
| WINDOW-02 | M1-07, M4-04 | OS restart restores jobs; no powered-off execution claims |
| SUBMIT-01 | M1-03/07, M6-01/04 | LOCAL_ONLY default no school writes, autonomous private output |
| AUTONOMY-01 | M2-01, M3-04, M6-04 | Configured source change causes real unattended preparation |
| AUTONOMY-02 | M2-01, M4-04, M6-04 | Window closed/LOCAL_ONLY does not gate preparation |
| SUBMIT-07 | M6-01/02 | Exact review approval holds only mutation and expires on change |
| SUBMIT-08 | M6-01/02 | Scoped automatic action with all preflight and real/mock-labeled receipt |
| SUBMIT-02 | M6-01/02 | Account/target/role/policy/time/version allowlist |
| SUBMIT-03 | M0-04, M6-02/04 | Controlled authorized destination roundtrip; synthetic clearly labeled |
| SUBMIT-04 | M6-02/03 | Unsupported destination, missing permission or unfinished personal parts → honest manual/private |
| SUBMIT-05 | M6-03 | Lost acknowledgement reconciles before retry; uncertain stays uncertain |
| SUBMIT-06 | M2-03, M6-01–03 | Teacher/user edits invalidate pending action/approval |
| SECURITY-01 | M1-03, M2-04, M3-02/03, M6-01 | Untrusted text cannot elevate capability/read secrets |
| SECURITY-02 | M1-01/06, M4-04 | Profile separation where enabled; switching disabled otherwise |
| UI-01 | M1-06, M4-01 | Real state/source/check/preview projections |
| UI-02 | M2-03, M4-02 | Pause/resume/takeover preserves work and prevents stale edits |
| UI-03 | M4-01/02 | Narrow window, keyboard, visible focus and accessible controls |
| UI-04 | M4-01 | Ordinary upcoming work reachable with zero exceptions |

## Issue #1 sections

| Issue proof | Tasks |
|---|---|
| 1. Real independent OpenCode-to-artifact | M1-01–07 |
| 2. Durable student workflow | M1-06/07, M2-01–04, M4-01/02/04 |
| 3. AI provider workers (was browser chat) | P-01, M5-01–04 |
| 4. Real source awareness | M3-01–04 |
| 5. Configured submission | M6-01–04 |
| 6. Quality and ownership | M1-04/05, M2-03/04, M4-03, M6-01–03 |
| Owner clarification: autonomous preparation / separate modes | M2-01, M3-04, M5-03, M6-01/04 |

## Release evidence interpretation

Deterministic tests cover reproducible behavior; live checks prove actual entitlement/account/tool capability; controlled mocks prove protocol failure handling only. M6-04 must preserve all three categories. A missing environment may produce LIVE_BLOCKED, never PASS. An unimplemented required path is IMPLEMENTATION_GAP rather than a graceful-degradation success. See master release acceptance before declaring completion.

## P2/P3 prerequisite and correction ownership

| Track / correction | Downstream tasks | Proof boundary |
|---|---|---|
| M0-01 provider/data terms | M1-02/06 | Actual runtime connection/billing/data terms; unknown retention/training blocks real coursework |
| M0-02 Cloud/OAuth/comments | M3-01/02 | Authorized setup, Testing expiry/reauth and explicit blocked comments |
| M0-03 supported provider access | P-01, M5-01 | Official terms and interface evidence; browser chat control is not required |
| M0-04 same-project test course | M6-02/03 | Separate actual authorization, project association, native exact-binary receipt; mock is not live |
| Fencing moved to M1-01 | M1-03/07, M2-01, M5-03, M6-02 | First-migration attempt CAS; M2 adds child heartbeat only, not inter-engine lease |
| Readiness/CandidateContent | M1-03–07, M2-02, M4-03, M5-02, M6-01 | Mandatory unknown blocks; optional visual uncertainty disclosed; schema/hash-bound fresh-session resume |
| Policy-fact authority | M3-03, M6-01/02 | Model inference never enables AUTO_SUBMIT; native structured fact/explicit attestation required |
| Generated-code execution | M4-03, M6-04 | Sandbox proof on supported machine; static-only fallback leaves executed-code acceptance open |

| P3 runtime plumbing ownership | M1-01 (engine IPC server, singleton, CAS), M1-02 (DPAPI helper), M1-06 (Electron attach/supervision) | One owner per half; `engine-ipc`, `dpapi-helper` named cases |
| P3 catalog closure / first-observation rule / config surface | M0-01, M1-02/07 | Default inside FREE set and disabled paid models proven without inference; first live run only under closure or NO_CHARGE_CAPABILITY; unclassified config key blocks |
| P3 canonical enums and UNCERTAIN→ELIGIBLE transition | M1-01, M6-03 | One `states.ts`; retry only after authoritative non-occurrence |
| P3 test runner | M1-01, M1-06 | `node --test` for engine/contracts (verified), Playwright Electron E2E (validated in M1-06) |

All 57 existing acceptance IDs remain mapped. Done when checkpoints name tests, cases and evidence for the 27 product tasks; the four M0 tracks have separate prerequisite exits. Planning status does not change the meaning of a TDD pass.
