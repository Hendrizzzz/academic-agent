# Independent M1-01 review record — 2026-10-29

**Latest disposition: M1-01 READY; accepted.** Final targeted review below closes
R1/R2/R3; the lead verified its documentation-only condition. Reviewed product code
`b187cda858bcddbd9aa42cf6c2248dd31a965ab7`; final integrated checks at
`ca37d307b6d3604193114f002bd1cf57c84152a6` include the preserved owner governance
commit (40 targeted / 52 integration / 2 unit, typecheck/build/spec-freeze pass).
Earlier open findings/counts are historical; owned nonblocking follow-ups remain.

Range: `9137c5870432a8f57d30034be2b21e03a936089e..ad3897e6375b6d8091dbf0034606e169441f21d0`.
Reviewer: Anthropic `claude-opus-5-5`; lead: OpenAI Codex. Actual model confirmed by CLI result modelUsage. Existing Claude Max first-party login, safe mode, tools disabled, strict MCP config, no fallback model; API/provider override environment removed. Read-only review in branch `codex/m1-01-independent-review`, separate worktree `academic-agent-m1-review`. Written task/prohibition brief and line-numbered full source/tests/contracts plus full implementation diff supplied on stdin. No product inference, credentials, school access or school writes. Review is static; lead reruns tests and owns all fixes. Snapshot omitted evidence/lockfile, explicitly acknowledged below; follow-up must include them and the final delta.

# M1-01 independent review: range `9137c58..ad3897e`

**Reviewer:** Claude Opus 5.5 (Anthropic, `claude-opus-5-5`). The branch name suggests the lead is an OpenAI Codex model. If that is right, this review meets the cross-family requirement.

**Method:** I read the supplied sources and tests only. I made no tool calls and ran nothing. Every reproduction below is derived from reading the code and still needs to be confirmed by running it.

I did not receive the evidence file (`docs/implementation/evidence/M1-01-ipc-2026-10-29.md`), the task note or a lockfile, so I have not assessed them.

---

## Blocking findings

### H1. ACL hardening rewrites an arbitrary existing directory before checking that it is a dedicated profile

**Locations:** `apps/agent/src/transport/profile.ts:13-21` runs before `profile.ts:29-46`. `profileLocation` (`profile.ts:51-66`) accepts any absolute directory except a drive root.

**What happens:**
- The script checks only the owner. It then makes the root ACL protected, removes every ACE and grants FullControl to the current user and SYSTEM.
- `SetAccessControl` uses `SetNamedSecurityInfo`, which propagates the new inherited ACEs into the whole existing tree.
- Only after that does it check for reparse points, foreign ACEs and the 10,000-entry limit, and refuse to start.
- The refusal does not undo the change. A 15 s `spawnSync` timeout (`profile.ts:69`) can also kill the process partway through propagation.
- The overlap check (`main.ts:51-53`) protects only the installation directory.

**Impact:** `--profile-root "$env:USERPROFILE\Documents"` (or any typo pointing at real user data) strips Administrators and other inherited grants from that tree. Documents contains the legacy "My Music"-style junctions, so the engine then fails with `PROFILE_REPARSE_POINT`, after the damage is done. This change is hard to reverse.

**Reproduction (scratch directory only):**
1. Use the setup from `profile-refuses-preexisting-broad-child-acl` (`tests/integration/engine-ipc.test.ts:192-209`).
2. Capture `icacls <root>` before launch.
3. Launch the engine. It is refused with `PROFILE_PRIVACY_UNAVAILABLE`.
4. Run `icacls <root>` again. The root is now protected and lists only the user and SYSTEM.
5. Adding the assertion "root ACL unchanged after refusal" to that test should make it fail.

**Fix:**
- Do a read-only scan first.
- Mutate only a root the engine created itself (a new or empty directory) or one that already carries an engine-written marker or DB.
- Otherwise refuse without changing anything.

### H2. Token expiry or nonce exhaustion leaves an unauthenticatable engine holding the singleton

**Locations:** `main.ts:65` (24 h expiry), `pipe-server.ts:26` and `pipe-server.ts:39`. Nothing ever exits the engine.

**What happens:**
- After `expiresAt`, or after 16,384 nonces, every handshake is destroyed, including `engine.stop`.
- The process keeps the pipe, so any replacement engine exits with `EADDRINUSE` (`main.ts:54`). CONTRACTS forbids the replacement from rotating the token.
- The engine is meant to run detached across window closes. After about 24 h it becomes a zombie that M1-06 can neither attach to nor replace, short of killing the process.
- The 5 s idle timeout on authenticated sockets (`pipe-server.ts:23`) and the 64-frame cap (`pipe-server.ts:30`) force frequent reconnects. Each reconnect uses a nonce, so a polling client can exhaust the nonce budget within one launch.

**Reproduction:**
1. In a scratch copy, change `86400000` to `3000` at `main.ts:65`.
2. Launch and wait 4 s.
3. `authenticate()` is destroyed and `engine.stop` cannot be sent.
4. A second `launch()` rejects with `EADDRINUSE`, and the first process stays alive.

**Fix:** On expiry or nonce exhaustion, stop dispatch, fence attempts, close the store, then release the pipe and exit. A relaunch then issues a fresh token without violating "never rotate an active token". Add a test that drives expiry through the real engine, not only through `listenPipe`.

This is the engine side of IPC, so it belongs in M1-01. It must be fixed before M1-06 consumes the engine.

---

## Medium findings

### M1. Profile scan has a hard ceiling that the planned layout will exceed, and quarantine grows without limit

**Locations:** `profile.ts:44-45` (10,000 entries) and `profile.ts:69` (15 s timeout). `database.ts:162-167` and `database.ts:195-198` add quarantine files on every startup and never remove them.

**What happens:**
- Every launch rewrites and propagates the root ACL across the whole tree.
- Every launch also re-hashes every artifact in full (`database.ts:183-194`).
- CONTRACTS puts `<profile>/opencode-runtime/` (XDG data and cache) under the profile, and that alone can exceed 10,000 entries.
- Once over the limit, startup fails with the generic `PROFILE_PRIVACY_UNAVAILABLE`. On a slow disk, the 15 s timeout may fire before the count is even reached.

**Reproduction:** Create 10,001 files in `<profile>\quarantine` and launch. The engine is permanently refused. Repeated crashes during staging reach the same state without tampering.

**Fix:**
- Scan only the private-state entries the engine owns.
- Bound and age out quarantine.
- Decide where `opencode-runtime` lives before M1-02.

### M2. Rate and slot limits apply before authentication, so any connecting process can lock out the legitimate client

**Location:** `pipe-server.ts:15-16`.

**What happens:**
- The 256-per-minute budget and 32 concurrent slots are global and consumed before any authentication.
- One process opening 257 connections a minute, or holding 32 sockets for 5 s each, denies the real client.
- MS documentation for the default named-pipe security descriptor says Everyone gets read access. A different standard user might therefore be able to connect, which would make this a cross-user denial of service. **This needs confirming on the machine.**
- The pipe name is a deterministic hash of the profile path (`profile.ts:64`), so another user could also pre-squat it. The engine's `EADDRINUSE` cannot tell squatting apart from a legitimate second engine. Telling them apart is left to M1-06.

**Reproduction:** Open and close 257 connections from a helper within one minute, then call `authenticate()`. It is destroyed at line 16. Repeat the helper as a second local user to test the DACL question.

**Fix:** Keep a separate small pre-auth budget with fast eviction, and reserve capacity for authenticated or attaching clients. Consider an explicit pipe DACL (requires native code or a helper).

### M3. The requirement-revision CAS check can never fail in practice

**Locations:** `database.ts:98`, plus the schema.

**What happens:**
- `requirement_revision_id` is fixed for each work order, so `guard` only compares the fence against the work order's own column.
- Projects have no current-revision pointer, and a superseding revision does not fence older work.
- `one_active_revision` is per revision, so a work order on r1 and one on r2 can both hold active attempts and both publish.

**Reproduction:**
1. Create r1, enqueue w1 and claim a1.
2. Create r2, enqueue w2 and claim a2. This succeeds.
3. `checkpoint(a1)` and `publishCandidate(a1)` both still succeed.

**Scope:** Source-change reconciliation belongs to M2, but the schema is M1-01's. I recommend adding `projects.current_revision_id` (or supersession) now and checking it in `guard`.

### M4. Client IPC can mint attempt fences and write checkpoints

**Location:** `main.ts:33-36`.

**What happens:** Any authenticated client can `attempt.claim` (moving work to PREPARING with no route or packet gates) and write arbitrary checkpoint payloads. This mixes the UI-client role with the worker/runner role, contrary to "narrow queries and validated commands".

**Scope:** Acceptable as test scaffolding for M1-01. Before M1-03 or M1-06, restrict these operations to an internal or test-only surface.

---

## Low findings

### L1. `takeOver` and `endAttempt` edge cases (`database.ts:111-121`)

- **Missing audit:** Takeover on a work order with no active attempt (READY_TO_PREPARE, PREPARED_PRIVATE, FAILED, already PAUSED) still moves it to PAUSED. No audit event is written (line 119 is conditional), which violates "all transitions record actor/prior/new".
- **Lost resume state:** A second takeover overwrites `resume_state` with `PAUSED`.
- **Startup brick:** Line 114 throws inside the `fenceInterrupted` transaction. A legacy or corrupt row that is CANCELLED with a non-null `current_attempt_id` therefore stops the engine from starting.

### L2. Windows durability and file-lock robustness (`database.ts:146`, `database.ts:183-198`)

- **Power loss:** A commit can become durable while the rename's directory entry does not. On the next start the artifact is marked MISSING and its bytes are quarantined as an orphan. There is no roll-forward for a COMMITTED journal row whose candidate is still present.
- **Transient locks:** An EBUSY/EPERM from antivirus during `renameSync` permanently quarantines the candidate, or blocks startup if it happens during `reconcile`. There is no bounded retry.

### L3. Reconcile bookkeeping is not atomic (`database.ts:176-180`, `database.ts:195-198`)

- A crash between moving a file and updating the journal leaves `quarantine_path` NULL on the next pass.
- Orphans are quarantined with no DB record.
- A candidate *directory* (M1-03's planned "candidate directories") causes `PROFILE_REPARSE_POINT` and blocks startup.

### L4. WAL mode is not verified at startup (`database.ts:21`)

The engine never checks that `journal_mode` actually became `wal`. UNC or network roots are accepted (`profile.ts:53`).

### L5. `ROLLBACK` can mask the original error (`database.ts:38`)

If `COMMIT` fails and SQLite has already rolled back, the `ROLLBACK` call throws and hides the original error. Check the transaction state first.

### L6. Leftover token files (`main.ts:66-69`)

A crash before the rename leaves `endpoint-*.tmp` files containing tokens. They are never cleaned up and count toward the M1 scan limit.

### L7. ACL failure reasons are discarded (`profile.ts:48`, `profile.ts:70`)

All failure reasons (owner, child ACL, scan limit, reparse point) collapse into one code. Return an allowlisted reason instead.

### L8. `tsconfig.json` lacks `verbatimModuleSyntax: true`

Without it, a future non-`type` import of a type-only export passes `tsc` but fails under Node type stripping.

### L9. Staging details

- **Spawn target:** M1-06 should spawn `runtime\node.exe` with an argument array, not `engine.cmd` with `%*`. Spawning `.cmd` needs a shell and runs into Node's `.cmd` spawn restrictions.
- **Smoke coverage:** The staged smoke run still imports the source `pipe-server.ts` for 2 of its 10 tests (`engine-ipc.test.ts:12`, `:232`, `:245`).
- **Username in manifest:** `manifest.runtimeSource` records the absolute host path, which includes the Windows username. Keep it out of committed evidence.

### L10. Staged engine allows a profile inside the checkout (`main.ts:51-53`)

`installRoot` is `dist/engine`, so a profile under the repository but outside `dist/engine` is accepted.

### L11. PowerShell dependency is a design risk to escalate

PowerShell Constrained Language Mode, AppLocker or WDAC blocks the *whole engine*, not just onboarding, as DPAPI does. School-managed laptops commonly enforce these policies. Failing closed matches the contract, but this availability risk should go to the owner.

### L12. Test gaps

- The 32-slot, 256-per-minute, 64-frame and nonce-cap limits are untested.
- `auth-before-any-data` never sends a query while in the `proof` state.
- "Cross-profile lookup denial" is tested only as a DB-open `PROFILE_MISMATCH`.

### L13. Documentation gaps

- The Electron 45.1.0 and TypeScript 7.0.2 selections are recorded only in `package.json`, not in CONTRACTS as the checklist requires.
- No lockfile appears in the supplied diff.

---

## Justified deferrals (not findings)

| Item | Deferred to |
|---|---|
| Production Node provenance and licenses (`productionProvenanceVerified:false` is honest) | M4 |
| Typed `PublishConflict`, prior-artifact guard, readiness classification, `parent_artifact_id` | M1-05 |
| Pause, resume, cancel and hand-back commands (takeover currently ends in a stuck PAUSED state) | M1-06 |
| Client half of the handshake, attach, `prebound-pipe-not-trusted` | M1-06 |
| Per-attempt event sequence numbers, CandidateContent and checkpoint schema validation | M1-03 |
| DPAPI helper | M1-02 |
| Heartbeats and source reconciliation | M2 |
| `smoke:free` as an explicit LIVE_BLOCKED placeholder | Correct for M1-01 |

## Done-when assessment

| Item | Status |
|---|---|
| `store-recovery` named cases (`migration-reopens-identical-ids`, `stale-attempt-cas-rejected`, `incomplete-journal-reconciled`, `duplicate-enqueue-once`) | Present and substantive |
| `engine-ipc` named cases (`second-engine-eaddrinuse-exits`, `auth-before-any-data`, `wrong-or-stale-token-rejected`) | Present and substantive |
| Commands and typecheck exit 0 | Reported by lead; not re-run by me |
| Singleton ordering: listen → ACL → DB → fence → reconcile → token → activate | Correct; the second engine does not touch the token or DB |
| Mutual HMAC: role and profile binding, launch and nonce binding, expiry, constant-time compare | Correct cryptographically; expiry lifecycle is wrong (H2) |
| Attempt CAS on attempt ID, sequence and ownership epoch, after restart and after takeover | Correct; revision component is vacuous (M3) |
| Publication order staging → journal → rename → commit; no phantom files; prior artifact preserved | Correct for crash and DB failure; power-loss roll-forward missing (L2) |
| Migration v1 → v2 | Preserves IDs and fences legacy claims; acceptable |
| Profile and token privacy | Achieved on success, but the mechanism is unsafe on non-dedicated roots (H1) and brittle as the profile grows (M1) |
| Runnable staging separation | Adequate for a development copy |
| Evidence file | Not reviewed (not supplied) |

**Verdict:** M1-01 is **not done**. H1 and H2 should be fixed, with regression tests, before sign-off. M1 should also be addressed before M1-02 places the runtime under the profile. M2–M4 can be tracked as pre-M1-03/M1-06 work, and everything else is minor.

## Lead response at the following checkpoint

M1-01 remains incomplete. This is a disposition checkpoint, not reviewer sign-off
on subsequent code. The lead wrote every production fix.

| Finding | Disposition / evidence / remaining work |
|---|---|
| H1 | Accepted. RED: non-dedicated tree was accepted and hardened. Fix: only empty roots can be hardened; marked or recognized already-private legacy stores receive read-only checks. Regression compares root/child SDDL and bytes; compatibility test preserves the pre-marker store. Follow-up review required. |
| H2 | Accepted. RED: actual short-expiry engine stayed alive holding singleton. Fix: expiry/nonce exhaustion retires dispatch; main fences work with IPC_CREDENTIAL_RETIRED, closes storage, releases pipe and exits. Real process expiry/relaunch/checkpoint/stale-fence test passes using a process-only Date preload, no production test switch. Nonce-cap retirement saturation still needs verification. Follow-up review required. |
| M1 | Accepted scaling problem. Removed ACL propagation on reopen, replaced width-sized traversal with depth-first iterators, removed 10,000-entry ceiling; 60-second fail-closed watchdog remains. More than 10,000 entries reopen with unchanged root ACL. Quarantine aging/indexing remains open; never silently delete retained drafts. M1-02 must verify its actual private runtime tree. |
| M2 | Known availability limitation; no custom pipe DACL or second-user denial-of-service protection claimed. Slot/rate/recovery tests pass. Any hardening must preserve authentication bounds and approved fail-visible prebinding behavior. Carry into M1-06 attach/M4 hardening; assess at follow-up. |
| M3 | Source supersession/activation belongs to M2. M1 deduplicates and claims per project/revision, as CONTRACTS explicitly requires; immutable distinct revisions alone do not authorize source activation. Wrong-revision fences are still rejected. Do not introduce a current-source policy implicitly; confirm scope in follow-up. |
| M4 | No runner/inference exists, so claim creates a fenced storage shell only. Before M1-03/06, keep route/packet gates in trusted execution and restrict client mutation surface. Not evidence of eligible execution. |
| L1 | Reproduced and fixed in follow-up: schema v3 preserves v2 events and supports NULL attempt for work-level audit. Repeat takeover preserves resume_state. Restart fences dangling/orphan claims, preserves PAUSED/CANCELLED and all history; no implicit resume. Tests pass; independent follow-up pending. |
| L2–L3 | Follow-up adds bounded rename retry and durable retention plans/index: interrupted move/bookkeeping windows recover associations, orphan/legacy bytes remain indexed and retained. Synthetic failure injection passes. Hardware power-loss roll-forward remains unproven, explicitly deferred to M4 durability validation; missing files fail verification. Candidate directories/trusted publisher belong to M1-03/05. No silent draft deletion or readiness claim. Review this disposition. |
| L4–L5 | Fixed in follow-up: read back actual WAL at startup; non-WAL refuses. Check isTransaction before rollback; secondary rollback failure closes store and preserves primary exception. Failure-injection tests pass; independent follow-up pending. |
| L6–L7 | Fixed in follow-up: remove only canonical stale endpoint UUID temporary credentials after singleton/privacy checks; preserve unrelated drafts. Return allowlisted privacy reasons; suppress PowerShell progress XML rather than forwarding stderr. Regression tests pass; independent follow-up pending. |
| L8 | Accepted: verbatimModuleSyntax enabled; typecheck verifies current imports. |
| L9 | engine.cmd is a manual developer launcher; M1-06 must spawn node.exe directly with an argument array. Two in-process pipe cases still import checkout source; the remaining process cases use the staged executable/entry. Host-copy manifest is ignored, not committed as a user-machine artifact. |
| L10 | The shipped installation boundary is dist/engine; never place real runtime data in the checkout. Repository data exclusion remains a development discipline, not a claimed OS security boundary. |
| L11 | Fail-closed PowerShell dependency remains explicit; no managed-school-device support proof. Record actual target failure as a capability blocker when observed; no blanket owner permission needed for ordinary engineering here. |
| L12 | Slot/rate/expiry/reparse/growth coverage plus proof-state query, 64-frame cap and full 16,384-nonce retirement/rebind pass. Cross-profile record lookups are explicitly denied in separate stores, alongside DB-open mismatch. No second-user DoS/access proof or secure switching UI is claimed. Independent acceptance review pending. |
| L13 | Version selections added to CONTRACTS. package-lock.json exists from earlier storage checkpoint; omitted from review packet, not missing from repository. Supply it, existing evidence/task note and final delta at follow-up. |

Next: rerun this checkpoint, close remaining mandatory findings (especially L1,
WAL/error handling and nonce retirement coverage), then request the same different-
family reviewer to assess the fixes and missing evidence against the final range.
Do not start M1-02 or call M1-01 complete yet. No owner decision is pending.

## Follow-up independent review of `bd512c9` — 2026-10-29

Exact implementation: `bd512c9151183abcecc79d0a0baa84c65e050809`.
Actual reviewer result modelUsage: **only `claude-opus-5-5`**, is_error false.
Existing first-party Claude Max login reverified (`claude.ai`, firstParty, max);
safe mode, tools disabled, strict empty MCP config, settings sources disabled,
no session persistence, API/provider overrides removed, no fallback model.
Read-only review CWD remains `academic-agent-m1-review`; supplied snapshots come
from `git show <exact SHA>:<path>`, not that worktree's older checkout.

The first attempt timed out at 240 seconds without a report, not approval. The
retry returned a report with a 600-second deadline. Packet: 32 files, 318,686 UTF-8
bytes; SHA-256 `7402448de2837f4f43a612c0e013de3ac6629a80ebc126ed16494f9f3fca6895`
(reconstructed with the same deterministic snapshot builder, no inference).
It included current source/tests/contracts, task note, both evidence files,
lockfile, original review and production delta `ad3897e..bd512c9`.
This is static review; host results remain the lead's independently run checks.

### Reviewer verdict and assessment (preserved finding summary)

**REVISION REQUIRED (narrow).** H1/H2 and most low findings are resolved. R1/R2
are small engine defects; R3 is required evidence binding. The reviewer explicitly
allowed a targeted follow-up of this delta rather than another full-range review.

Resolved: non-dedicated-root ACL mutation; expiry and actual nonce-cap retirement;
takeover audit/resume state and inconsistent paused/cancelled/orphan fencing; WAL
read-back refusal; primary rollback error preservation; durable retention plans
across move/bookkeeping windows; bounded rename; temporary tokens; allowlisted
privacy diagnostics; verbatim imports; proof/frame/slot/rate coverage. Lockfile,
evidence and task note were supplied and assessed. All named M1-01 tests were
considered substantive. Reported commands were not rerun by the reviewer.

| ID | Reviewer finding / scenario | Lead disposition |
|---|---|---|
| R1 medium | profile.ts reads UTF-8 Node stdin using PowerShell 5.1's OEM decoder. A non-ASCII username/profile path can become mojibake and fail every launch. Suggested ASCII-escaped JSON or explicit UTF-8 input; close if host RED does not reproduce. | Reproduced on host: `academic-ñ-学-` failed with PROFILE_CHECK_FAILED. ASCII JSON escaping preserves UTF-16 code units; real start/reopen/authenticate regression passes. |
| R2 medium | Secondary rollback failure closes Store, but main keeps authenticating and holding the pipe while requests fail until stop/expiry. Suggested scheduling stop when store.closed. | Reproduced: CLOSED_STORE_STILL_OWNS_SINGLETON. After dispatch, closed storage schedules STORE_UNAVAILABLE shutdown. Process-only SQLite preload injects secondary rollback failure, preserving primary NOT_FOUND response; engine exits 1, replacement launches, restores checkpoint and rejects old fence. No production fault switch is staged. |
| R3 required | Evidence must name exact implementation SHA and fresh counts/diagnostic. Old task header/counts conflict; old schema-v2 diagnostic contains username fragment and lacks WAL read-back. | Bind final checks to exact code SHA; label historical sections superseded, refresh schema-v3/WAL diagnostic, redact TEMP path, and record packet hash/review binding. Final targeted re-review pending. |

### Nonblocking findings and explicit owners

| ID | Finding | Owner / constraint |
|---|---|---|
| R4 | A private legacy root is recognized but never receives a marker; adding an unallowlisted runtime directory then fails recognition. | **M1-02 before creating its runtime tree:** write marker after successful legacy privacy verification; keep existing ACLs read-only. |
| R5 | Profile identity lowercases paths, while persisted artifact/retention paths compare case-sensitively; case-only folder rename can refuse reopen. | **M4 profile relocation/hardening:** normalize or use relative paths with migration; no profile relocation/switching support claimed in M1. |
| R6 | Unexpected subdirectories in candidate/artifact/quarantine folders use misleading PROFILE_REPARSE_POINT and stop startup. | **M1-03 before directory candidates:** distinguish unexpected directories, then implement confined directory handoff with M1-05; retain bytes. |
| R7 | Orphan-active fencing audits NULL pointer rather than linking the orphan attempt ID. | **M2 recovery/history:** select/link the actual active attempt before deactivation. Attempt history itself is preserved; work-level transition is audited now. |
| R8 | Claim's CAS UPDATE changes result is unchecked; BEGIN IMMEDIATE/single writer makes it safe today. | **M2 claim hardening:** assert one changed row and roll back inserted attempt on failure. |
| R9 | UNC/network roots are accepted although WAL over SMB is unsafe. | **M4 storage support boundary:** explicitly reject unsupported remote roots (except extended local drive syntax), or validate supported storage before claiming it. No network-filesystem support is claimed now. |
| R10 | Startup error fallback emits error.message without an allowlist. Current messages reviewed are benign. | **M4 diagnostic hardening:** allowlist startup codes; never forward arbitrary exceptions. Privacy helper reasons already allowlisted. |

The reviewer explicitly said R4–R10 do not block M1-01. These remain owned work,
not silently resolved findings.

### Accepted task boundaries

- **M2:** current-revision activation/supersession before another revision executes.
- **M1-03/M1-06:** restrict shell/claim/checkpoint IPC before UI consumption; UI must not mint execution fences. No eligible worker runs exist now.
- **M1-06/M4:** preauth rate/slot DoS and second-user access/DACL; client handshake, attach, spawning Node directly, pause/resume/hand-back.
- **M1-02:** actual private-runtime ACL scan budget and R4 compatibility; later UI owns quarantine aging, never automatic draft deletion.
- **M4:** hardware power-loss roll-forward and production Node provenance/licenses. Missing files never count VERIFIED; bytes are retained.
- **M1-03/M1-05:** candidate directories, trusted publisher/readiness and PublishConflict.
- **Capability blocker when observed:** PowerShell CLM/WDAC availability; no blanket managed-device support claim.

The reviewer found these genuine later-task boundaries; no M1-01 Done-when case
depends on them. Lockfile v3 exact pins match package.json, all entries are dev
with integrity values, no runtime npm dependency ships, Electron remains metadata.
Registry integrity and actual host commands cannot be verified statically.

Required exit: fix/test R1/R2, bind R3 evidence to final code SHA, then targeted
different-family review. No approval or M1-01 completion is inferred yet.

## Final targeted review — M1-01 READY, 2026-10-29

Reviewer: actual **Anthropic `claude-opus-5-5` only** in result modelUsage,
is_error false. Same verified first-party Max login, safe mode, tools disabled,
strict empty MCP config, settings sources disabled, no session persistence,
provider overrides removed and no fallback. Static review only; no tool/test run
or product inference by the reviewer. Ten exact committed file snapshots and the
code/test delta were supplied for `bd512c9..5dd6a2206581ab3e56dd4049cff13a1769102cbd`.
Packet: 137,036 UTF-8 bytes, SHA-256
`93401c07f15730bcdec979c858faa7966dba64db7b3e4460511d0e624b374ab5`.
It contained both evidence files, canonical task note and prior review; BUILD_STATUS
was not included in this targeted packet and was explicitly not assessed.

**Verdict: M1-01 READY. No blocking regression found.** Acceptance is for product
code **`b187cda858bcddbd9aa42cf6c2248dd31a965ab7`**, with the evidence-binding update
in **`5dd6a2206581ab3e56dd4049cff13a1769102cbd`**.

| Finding | Final reviewer disposition |
|---|---|
| R1 | Closed. Regex escapes UTF-16 code units to pure ASCII, including surrogate pairs; JSON.stringify handles controls/lone surrogates. PowerShell ConvertFrom-Json reconstructs the path. Start/reopen/authentication covers empty and read-only recognized roots. |
| R2 | Closed. The test traces NOT_FOUND → secondary rollback failure → closed store → preserved primary error → scheduled stop → exit 1 → released pipe. Relaunch, without preload, fences the old attempt via PROCESS_RESTART and preserves committed checkpoint data. Staging excludes fault fixtures; stopping latch prevents duplicate shutdown. |
| R3 | Closed subject to lead confirming b187cda..5dd6a22 is documentation-only. Exact implementation SHA, fresh schema-v3/WAL diagnostic, redacted TEMP path, one canonical next step and consistent 26+14=40 / 50+2=52 counts are present. |

**Mechanical R3 condition verified by the lead:** `git diff --name-only
b187cda858bcddbd9aa42cf6c2248dd31a965ab7
5dd6a2206581ab3e56dd4049cff13a1769102cbd` contains only these five docs:
BUILD_STATUS, M1-01 task note, storage evidence, IPC evidence and this review file.
No code or test changed. Thus the conditional approval is satisfied.

Nonblocking follow-ups from the final review (keep owners; no hidden resolution):

- Test-only raw-path PowerShell helpers may fail when the host TEMP username is
  non-ASCII. **M1-06 test portability**; production helper is fixed.
- Fatal-store exit 1 currently follows the closed-handle fencing error. Keep the
  exit-status regression test; **M1-06 supervision** should make fatal exit explicit
  if fencing semantics change.
- STORE_UNAVAILABLE is not persisted/emitted because storage is already closed.
  **M1-06 supervision diagnostics / R10 M4** must expose a safe reason.

Reviewer explicitly permitted the lead to record M1-01 acceptance and start
M1-02 with **R4 legacy marker compatibility before creating the runtime tree**.
R4–R10 and prior accepted task boundaries stand unchanged. This is not a security
audit, product inference, production packaging approval or M1 milestone completion.

## Owner-directed readability delta review — 2026-10-29

Base: `5f6af2dee2fe8e18624a3d161b5f8f8cdc9ea1d6`.
Final implementation: **`2f281e17f7c7ceab62d266fd6db319fe35ed62fa`**.
This is a focused review of new Store/transport/build organization, not another
full-range M1-01 acceptance review. All production code was lead-written.

Actual reviewer: Anthropic **`claude-opus-5-5` only** in both modelUsage results;
both processes exit 0, is_error false. Existing first-party Claude Max login
was reverified. Safe mode, tools disabled, strict empty MCP configuration,
settings sources disabled, no session persistence, API/provider overrides removed,
explicit model and no fallback. No product runtime, coursework or school access.
List-price cost estimates in modelUsage are not account billing evidence.

| Packet | SHA-256 | Scope / actual verdict |
|---|---|---|
| Focused comparison (86,635 bytes) | `2cbad9e20852b02f60635b192365cf4d5c02d22a587df76edea15f00e0228101` | Base and current Store modules, transport and staging code. **READY**, conditional on full final verification; no blocking regression. |
| Targeted dispatch correction | `d315c74066dfb9260ff142abab6e41ec5daf4599b40ec1da0bbd07169995fd57` | Final publication.ts, assembler and unchanged staging test. **READY, pending the fresh rerun**; remaining blockers none if verification passes. |

Reviewer findings and lead dispositions:

| Finding | Disposition / evidence |
|---|---|
| Low: publishCandidate called collaborator.stageCandidate, bypassing a public Store override/spy | Accepted and corrected to `this.store.stageCandidate`. Lead had independently found the same dispatch difference. Targeted reviewer confirms resolution; facade forwards to publication.stageCandidate, so no recursion. Fresh final checks run after correction. |
| Low: erasable-private helpers move off Store; own collaborator fields change Object.keys | Evaluated: deliberate internal organization, not public persistence/IPC/API behavior. Code scan found no external private-helper access in product/tests; unchanged suites pass. All 19 public Store methods, db/root/profileId/closed and connection operations remain available. |
| Low: generated staged module differs from checkout bytes; future assembler syntax/name collisions need care | Accepted evidence distinction. Final staged database.ts has its own SHA-256 in storage evidence. Fixed allowlisted modules and current import/declaration order checked; unchanged exact staging assertion and nested process runner pass. No claim of a general-purpose bundler or arbitrary future syntax support. |
| Info: SQL whitespace could bypass exact-string instrumentation | All 43 token streams match. Exact BEGIN/COMMIT/ROLLBACK text retained; the initial rollback-injection failure and correction are recorded. Final unchanged suites exercise the existing failure instrumentation. |
| Nit: comma declarations, terse profile locals and timestamp helper in types.ts | Optional readability preferences; no blocker. Retained to keep this refactor bounded; transport bodies and major store names are already expanded. |

Clarification: the assembler's `[^}]+` named-import matcher supports multiline
bindings (used by the actual inputs). The follow-up's optional remark that it
only accepts single-line named imports is inaccurate; default/namespace imports
remain unsupported and fail the import guard. Re-exports/duplicate top-level
bindings are not a supported future extension; no current input contains them.

The final reviewer condition is met: on Windows / Node v24.19.0 the lead ran
**40 targeted / 52 integration / 2 unit**, typecheck, build, five-file spec-freeze
and range diff checks, all exit 0. Exact original 16-file staging allowlist and
nested 14-case IPC smoke pass (12 staged-process, 2 checkout-source). Tests,
assertions, migrations, dependencies, contracts and frozen files are unchanged.
See final storage/IPC evidence sections. No production edits followed that run.

Static limits: reviewer ran no commands. Initial packet omitted tests/main.ts/
files.ts/migrations/tsconfig; targeted packet added the unchanged staging test,
not the generated output or facade. Lead inspected facade dispatch and executed
the staged process cases. Existing M1-01 security/provenance limits and R4-R10
ownership remain. No M1-02 implementation or M1 milestone completion is inferred.
