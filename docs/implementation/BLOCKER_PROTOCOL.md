# Blocker, change and resumption protocol

**Status: P3 FINAL — carried forward unchanged from P1 apart from this status line; awaiting owner release.** Applies to implementation after release, and to corrections of this plan. Keep one concise evidence record per real blocker; do not create a new bureaucracy for ordinary debugging.

## Decide locally or stop the affected action

**Ordinary engineering:** Independently resolve routine coding/config/test failures, compatible library substitutions, local file organization and straightforward integration defects. Reproduce, inspect exact failing boundary, form/test a hypothesis, apply the smallest robust fix and rerun relevant checks. Do not escalate every failed command. Preserve meaningful prior evidence and avoid uncontrolled retries.

**Significant blocker:** Escalate when a central assumption fails; necessary supported integration is missing; reasonable focused debugging stops producing progress; interfaces/approved requirements conflict; a significant architectural flaw appears; or a workaround adds major cost/security/reliability/maintenance risk. No artificial fixed number of failed commands is required. Timebox the investigation according to impact; actual evidence, not impatience, determines escalation.

**Authorization/safety:** Immediately stop the affected action before unapproved spending/inference, new account/credential permissions, unconfigured school writes, policy violation, unrelated private-data disclosure, unsafe destruction or consequential change to locked behavior. Existing standing authority for relevant permitted documents is sufficient; never manufacture repeated per-file approval gates. Continue unrelated safe work.

## Preserve a usable checkpoint

1. Stop/fence the affected attempt; retain usable files, current database and immutable artifact versions. For possible remote success, persist SUBMISSION_UNCERTAIN and reconcile; do not retry.
2. Record implementation branch/commit, approved plan commit/revision, failing task ID, prerequisite and last verified checkpoint. Include dirty-file list without secrets; never reset/discard unrelated work.
3. Save exact command/procedure, relevant versions, sanitized inputs, expected/actual behavior, exit code/stack trace and private log paths/hashes. Redact credentials/cookies and unrelated coursework. Clearly mark mocked versus live evidence.
4. Summarize attempted hypotheses/fixes and observed results. State the actual unresolved question and viable options/tradeoffs; recommend one only if supported.
5. Put a concise blocker entry in BUILD_STATUS with pointer to sanitized evidence and next action. New proposed blocker files: `docs/implementation/blockers/<task-id>-<short-name>.md`. Private details remain local.
6. Supply the ready-to-paste prompt below. Do not assume it was sent or reviewed. Independent tasks may proceed; dependent ones stay blocked.

## Reviewer / Higher-Level Escalation Prompt

```text
You are the independent technical reviewer for Academic Agent. Diagnose this
specific implementation blocker without restarting settled product discovery.

Repository: https://github.com/Hendrizzzz/academic-agent
Branch and implementation commit: <branch, full SHA>
Approved plan revision/commit and approval evidence: <revision, SHA, link>
Task ID / plan section: <ID, path, heading>
Blocker record: <repository path>
Last verified checkpoint / preserved work: <IDs, paths, hashes, commit>
Environment and invocation: <Windows/tool versions, exact command/procedure>
Expected behavior: <observable contract and requirement IDs>
Actual behavior: <error/exit/status; live/mock distinction>
Reproduction and sanitized evidence: <steps, log paths, relevant trace>
Attempts and results: <hypothesis → check → observed result>
Unresolved decision: <one precise question>
Options/tradeoffs and recommendation: <options, evidence, risks>
Unaffected work continuing: <task IDs>
Authority needed, if any: <spending/permissions/locked outcome; or none>

Inspect the cited approved requirements, plan tasks and actual source. Identify
likely root cause, a minimal viable correction, affected task IDs/downstream
dependencies, preservation requirements and exact verification for resolution.
Distinguish local fix from material plan change or owner authorization. Do not
approve paid routes, broader school writes or weakened acceptance implicitly.
Return severity, evidence and actionable corrections; state remaining unknowns.
```

## Review disposition and change control

Planner evaluates feedback critically. Record finding ID, severity, evidence, accepted/rejected/deferred disposition, rationale, changed task IDs and verification. Reject preferences unsupported by a demonstrated requirement/technical benefit with a reason; never silently ignore a safety finding. A deferred material issue remains open and cannot count as approved readiness.

| Change | Who proceeds / record |
|---|---|
| Local code/config/test fix preserving contracts | Implementer fixes, verifies, commits; brief evidence |
| Typo/path clarification with unchanged behavior | Correct affected documents; retain approval lineage and note nonmaterial correction |
| Interface/dependency/architecture/sequence change with significant downstream effect | Planner revises affected tasks/contracts/map, records impact and requests independent re-review before dependent implementation |
| Security, model billing, external-action or acceptance-criteria change | Stop affected path; independent review; explicit owner decision for new authority or locked product changes |

Approval always identifies an exact Git commit/revision. Reviewer approval does not grant credentials, spending or production mutation permission. If later commits change reviewed meaning, approval does not automatically cover them. Preserve completed work and migrate it rather than restarting milestones unnecessarily.

## Resume Implementation Prompt

```text
Resume Academic Agent from its last verified checkpoint, not from milestone start.
Repository/branch: <URL, branch>
Approved resolution and review/owner evidence: <finding IDs, links>
Updated plan revision/commit: <revision, full SHA>
Affected task IDs and files: <IDs, paths, sections>
Preserved completed work: <commits, checkpoint IDs, artifact hashes/paths>
Current implementation commit / dirty work: <SHA, scoped file list>
Resolved blocker record: <path; resolution and remaining limits>
Next actions: <ordered minimal steps; no redoing verified independent work>
Required tests/smoke procedures: <actual commands and expected observables>
Resolution criteria: <specific restored contract and evidence>
Remaining blocked tasks/authority: <IDs/conditions or none>

Load AGENTS.md and academic-agent-development, verify current files and approval
before acting, preserve unrelated changes, rerun affected integration checks,
record actual evidence in BUILD_STATUS and commit the verified correction.
Do not revive invalid approval, blindly retry uncertain submission or claim
live connectivity from mocks. Continue downstream only after criteria pass.
```

Close a blocker only when the resolution criteria were actually executed and recorded. A reviewer suggestion, configuration edit or lack of further messages is not proof of resolution.
