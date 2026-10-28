# P2 independent re-review — Claude Code Opus 5.5

**Status: DRAFT — AWAITING INDEPENDENT REVIEW; P2.** P1 received REVISION REQUIRED; P2 approval is not received. No application implementation is authorized by this package.

## Revision and preserved evidence

Repository: https://github.com/Hendrizzzz/academic-agent. Branch: `codex/implementation-planning`. Review the exact P2 commit supplied in the handoff; resolve it once and record the full SHA. P1 reviewed commit: `66d321cfe466890014114e523c677fc13132745a`. Original independent report is preserved unchanged at [reviews/66d321c-opus.md](reviews/66d321c-opus.md), commit `d0a849ab032ea8b602001781ff0e703f1cec7b8a`. [Dispositions](reviews/66d321c-dispositions.md) record all F-01–F-24 and optional notes, including qualifications/deferred developer-only fixes.

## Changed scope to re-review

- CONTRACTS: private OpenCode/RouteEvidence v2, CandidateContent schema, Readiness Policy, bundled Node/SQLite, DPAPI/pipe singleton and attempt/state/control contracts.
- MASTER_PLAN: runtime, M0/dependency/risk tables; new MILESTONES/00-prerequisites-and-capability-spikes.md; M1 in full.
- M2-01 attempt/heartbeat; M3-01/02 source realities and one M3-03 evidenceKind/preflight clarification; M4-03/04 code Sandbox/runtime packaging; M5-01 early probe; M6-01/02 backend prerequisite, authoritative facts and exact receipt.
- Per-task Done when additions, BASELINE re-verification, TRACEABILITY mappings, IMPLEMENTER_HANDOFF, BUILD_STATUS and small documentation hygiene (skill code span, TDD table continuation, developer shared-service warning).
- BLOCKER_PROTOCOL and original reviewer report remain unchanged. Accepted milestone bodies remain except explicit corrections/checkpoints; no production code was built.

## Qualifications and unresolved evidence

Private config sources, disconnected provider metadata, tier arrays/paid default and advertised API/config schemas were independently rechecked without inference; shared service stayed stopped. Reviewer-only behavioral observations are labeled separately. Hidden pin enforcement, event coverage, path policies, system/Console precedence, runtime account/terms, DPAPI/packaged IPC and actual Sandbox remain executable implementation gates, not planner-verified successes.

Owner answered F-14: block real coursework until retention/training terms are verified. F-13 browser scope decision is pending; retain target/blocker and OpenCode independence unless the owner explicitly authorizes a change. Optional F-18 fixture and F-24 launcher code fixes are deferred to separate developer-tooling work with their limitations documented.

## Ready-to-paste P2 re-review prompt

```text
Claude Code Opus 5.5 — perform a targeted independent re-review of Academic Agent P2.
Repository: https://github.com/Hendrizzzz/academic-agent
Branch: codex/implementation-planning
Exact P2 commit: <paste full SHA from the planner handoff>
Prior reviewed commit: 66d321cfe466890014114e523c677fc13132745a
Prior verdict: REVISION REQUIRED. P2 remains DRAFT; no implementation is requested.

Read root AGENTS.md and academic-agent-development, verify actual developer skill
availability and keep it separate from student runtime. Read the preserved original
review at docs/implementation/reviews/66d321c-opus.md and the F-01–F-24 dispositions
at docs/implementation/reviews/66d321c-dispositions.md. Compare P2 against P1 and
the approved DECISIONS/PRD/SDD/TDD and Issue #1 without restarting product discovery.

Re-review CONTRACTS; MASTER_PLAN runtime/dependency/risk tables; new M0 tracks;
M1 in full; edited M2-01, M3-01/02 and policy provenance sentence in M3-03,
M4-03/04, M5-01, M6-01/02; all Done when checkpoints; BASELINE, TRACEABILITY,
IMPLEMENTER_HANDOFF and REVIEW_PACKET. Inspect small documentation-only changes.
BLOCKER_PROTOCOL and accepted unaffected task bodies are carried forward.

Check private OpenCode service/config/auth isolation, every price tier/hidden
route, provider-granular limitations, preventative cost controls vs detective
audit, no-shell/no-web workspace permissions and owned-tree kill. Verify the
CandidateContent schema, mandatory FAIL/UNKNOWN readiness, nonprogress rule,
first-migration CAS fencing, bundled Node/SQLite, DPAPI helper, token/singleton
IPC and canonical pause/submission transitions are concrete and coherent.

Check early account/browser/OAuth/test-course tracks, comments coverage/browser
action allowlist, authoritative preflight facts, same-project controlled test
and exact binary receipt, Sandbox availability and static-only limitation.
Every task should have executable proposed checks, named cases and evidence;
unknown implementation facts must remain gates, never invented verification.

Owner F-14 answer: block real coursework until retention/training terms verified.
F-13 scope decision is pending; do not waive the browser target or invent an API.
Preserve autonomy, supported-web preference, complete OpenCode-free-only, optional
Codex, zero extra spend, standing relevant-document authority and separate submission.

Return reviewed full SHA and verdict APPROVE, APPROVE WITH NONBLOCKING NOTES, or
CHANGES REQUIRED. Reconcile each prior finding as resolved/open/disputed with
evidence; identify new regressions by severity, file/section/task ID, consequence,
actionable correction and verification. State whether this exact revision can
be handed to an implementer. Do not run inference, start/alter the shared service,
change account permissions or perform school mutations. Approval grants none of
those authorities. Preserve original review and provide a separate P2 review.
```

## Returning findings

Return the complete review here or commit a separate `docs/implementation/reviews/<P2-short-sha>-opus.md` and supply its path/full commit. Include reviewed SHA, actual reviewer/model and verdict. Planner records accepted/rejected/deferred findings and revises only affected tasks; material changes receive re-review. Approval must bind an exact revision and populate IMPLEMENTER_HANDOFF before execution. Missing feedback is never approval.
