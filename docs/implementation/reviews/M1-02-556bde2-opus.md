# M1-02 foundation review — 2026-10-29

Reviewed code: `556bde2e16912904b9e3ef7b09bed256aeafeabd`, base `3aeef2e`.
Actual Anthropic **claude-opus-5-5 only** in modelUsage; exit 0, is_error false.
Existing first-party Claude Max login reverified; safe mode, tools disabled,
strict empty MCP config, disabled settings sources, no persistence, removed API/
provider overrides, explicit model, no fallback. Static review, no host tests.

**Verdict: REVISION_REQUIRED. No M1-02 acceptance.**
Packet: 58,350 bytes, SHA-256
`1c33fcb2012cf02c541977d7cd83f41a65b7840cd21c6e6d1b9949121cdeaeba`.
Scope: gate/catalog/private-server/configuration/capabilities/DPAPI code; route/
private-runtime/DPAPI tests; R4 diff and blocker. Not full profile.ts, fixtures,
probe implementation or CONTRACTS.

Earlier 119,084-byte packet
`98f7e6f303cbb2c7f27ab7c23066d93fef31f48297a3dd0f8d79d79dc73972e3`
timed out after 240s, no parseable result/modelUsage, **no verdict**. Bounded retry
above completed within 480s. List-price estimates are not account billing evidence.

## Important findings and lead dispositions

All accepted before dispatcher/live acceptance. Lead fixes below have targeted
verification; independent targeted re-review is still pending.

| ID | Finding | Lead action / evidence |
|---|---|---|
| I-1 | Disabled route skips helper pricing despite failed disabled selection boundary | RED: disabled paid title qualifies. Removed skip; every route must resolve enabled FREE. GREEN. |
| I-2 | Material/grant/modalities/context absent from route binding; any string grants public exemption | RED: changed dispatch request/string authority accepted. Opaque engine-issued public grants and immutable document/request digest now bind profile/project/revision/documents/material/modalities/context. Exact dispatch scope checked. Negative and valid public-grant cases GREEN; public grant never authorizes coursework. |
| I-3 | Fixture handle usable live; source not runtime-validated | RED reproduced. Source literals validated; dispatch defaults LIVE_METADATA and rejects fixture handles. Fixture-only evaluation is explicit in tests. GREEN. |
| I-4 | Only version/hash shape checked; schema unbound; external executable TOCTOU | Live evidence now requires owned executable plus approved executable/schema hashes. Forgery GREEN. Actual pinned executable copied into private runtime, rehashed/ACL-checked; only copy executes. Live schema probe RED EXECUTABLE_NOT_PRIVATE, then GREEN, exact hash and 29 keys. |
| I-5 | Account/terms stale; unknown strings treated as known | RED reproduced old account/1970 terms/unknown training. Account 60s and terms 24h maxima; no future dates; known enum values. GREEN. Editable CONTRACTS freshness clarification, pending review, no frozen edit. |
| I-6 | Ancestor/config-dir entries could load code before verification; existing config trusted | Fingerprint/shape validation rejects unknown existing config, drift, extra config-dir entries, ancestor/system configs before native starts. Five startup/reopen tests GREEN; sentinels are nonexecutable and never loaded. Generated fingerprints remain private. |
| I-7 | Writer/source checker accept forged runtime and arbitrary configPath | RED reproduced outside-path write. Both require owned handle/exact runtime relationship; outside sentinel preserved, forgery refused. All seven config tests GREEN. |

Remaining obligations explicitly retained: trusted live fact producer, typed/
digest-bound no-charge evidence and structured closure rejection receipts,
complete actual agent graph, effective policy/permission/event/audit observations,
private stats cross-check, and explicit isolated onboarding. No caller boolean
is promoted into live proof. Producer, onboarding and dispatcher remain unfinished.

Refresh: newly captured facts require a new checkRoute handle; full snapshot/
request digest mismatches refuse reuse. Dispatcher must do this automatically
without losing checkpoint/state. Additional RED/GREEN regression rejects non-JSON
undefined/Date/function/NaN evidence instead of digest collisions.

Optional DPAPI hardening was not adopted: the released helper resolves from
SystemRoot; new entropy would change blob compatibility. Immutable JS base64
strings cannot be erased, and CurrentUser is not same-user malware protection.
No plaintext fallback or broader protection claim.

## Live blocker confirmed

Reviewer: **Critical for EXPOSED/UNKNOWN live runs**, which remain blocked.
Catalog filtering is not reachability. First inference to discover rejection is
forbidden. Existing options: genuinely verified NO_CHARGE_CAPABILITY account or
supported enforceable integration/version. This review authorizes neither.

Repeated no-inference probe after startup/private-copy fixes: exit 0, schema
`aa3cb47ef02efff3ef2ef6b1452ad63823a715eb4912ac46987254564b4c4219`,
config `a6cf4eb1e903d4bcabb835297ebdedcdb63c89d30760490378737f99bbddb888`,
source `f16f7830bea8693b5b3f3986c7dc8e4a89e4481767027a4e8ea2e65ae605a27d`.
All usable entries free; disabled create/switch accepted; closure false.
Scratch path-sensitive digests change on fresh runs. No account login, inference
or school action. Other-user DPAPI proof still absent; no onboarding performed.

Fresh full-suite verification and targeted review of fixes are pending at this
record's creation. M1-02 stays incomplete. M1-03 schema/packet/boundary work may
continue independently; live work cannot bypass account/data/cost/policy/audit.

## Incremental core review — 2026-10-30

Code base `5285aab2de3869d2d6f85ce21855445d5be5ec79` plus the new packet
broker supplied verbatim. Packet 106,924 bytes, SHA-256
`5151eef587333c1e6c080d99a6321697ea582e893c4489f7b0d1fbb01b99df35`.
Existing first-party Max auth reverified; same tools-disabled safe invocation,
strict empty MCP/config sources, no persistence/provider overrides/fallback.
Native bounded capture completed exit 0, is_error false; modelUsage contained
only claude-opus-5-5. Its list-price estimate is not a billing receipt. The earlier
106KB-equivalent context-mode review call exceeded its 300-second transport limit
without returning a verdict; it is not counted as approval.

**Verdict: REVISION_REQUIRED for incremental core; no Critical finding.**
Reviewer accepted I-1/I-2/I-4/I-5/I-7 corrections, I-3 at route-handle boundary;
I-6 largely corrected with residual startup shape/cache proof. It explicitly
excluded unfinished producer/billing/events/permissions/onboarding/runner work
from acceptance. No task or live call was authorized.

| ID | Finding | Current lead disposition |
|---|---|---|
| F1 | Lone CR, citation links/definitions, schemes, setext/ATX/list/table/emphasis forms can render differently from the explicit AST | Reproduced RED. Reject reported ambiguous forms, table continuation, GFM autolinks and marker changes. Pinned developer-only marked 16.4.2 adds accepted-structure differential test (no runtime dependency/staging change). Targeted GREEN. |
| F2 | Fixture broker can capture coursework using fixture route opt-in | Fixture mode now refuses COURSEWORK; positive tests use only scoped opaque synthetic-public grants. Serialized packets still lack authority; native default refuses fixture packets. |
| F3 | Packet byte budget not bound to route context | Measure serialized packet/payload UTF-8 byte upper bound, plus task-defined reserved context for host/native/output, against issued route.requiredContext. Overflow refuses. Runner must prove actual reserve use before dispatch. |
| F4 | Startup shape permits alias/cost/permission and unchecked-field overrides | Reproduced alias RED; exact model disabled-only entries, generated policies/permissions/agents and every remaining config field now compared. No product price/model aliases, including in probes. Synthetic no-inference probe now only selects an unavailable disabled ID; historical real alias evidence is retained honestly. |
| F5 | UTF-8 accepts NUL/binary; required extraction may be empty | Reject C0/DEL except tab/newline/CR and empty assignment/rubric extraction; unsupported binary originals remain blocked. |
| F6 | Unvalidated third route read, independent root/profile, unbounded title/locator | Reuse validate() result; derive profile identity via profileLocation; bound metadata strings to 4096. Snapshot paths remain canonical and confined. |
| F7 | Reference title not packet-bound; duplicate JSON keys; future context binding | Title substitution reproduced RED and fixed/GREEN. JSON inputs are parsed once and only normalized objects propagate; duplicate-key rejection remains tracked before cross-consumer raw-JSON handoff. Controller must derive CandidateContext from trusted packet, not a worker. |
| F8 | localeCompare digest ordering varies by ICU/locale | Retain current pinned schema algorithm for this host; portability normalization and re-pinning remain required before broader-host support. Unknown schema hashes already fail closed. No portability claim. |
| F9 | HOME/XDG caches not yet reconciled against actual loader lookup list | Remains M1-02 pre-live obligation with trusted producer/native source verification. No current dispatcher or eligibility claim bypasses it. |

Test gaps: grant expiry now asserts DOCUMENT_NOT_AUTHORIZED independently before
route validation; disconnected evidence asserts ROUTE_DRIFT. Synthetic-public
broker and context overflow paths have tests. Full current verification and
targeted follow-up verdict are recorded in subsequent checkpoint sections.

## Focused follow-up attempt — 2026-10-30

Target code `fcea6c97e516f2d5b95e22c75ff34b63e6cb8e5c`; packet 86,638 bytes,
SHA-256 `912f3f6822e409b98c876fb23b356eba938fd328c71475b2169279da400ed4f1`.
Scope: F1–F6 and source-title F7 fixes, with the declared remaining runtime and
tracked low findings excluded from acceptance. Same first-party Max/tools-off/
safe/strict-empty-MCP/no-settings/no-persistence/no-fallback invocation.
Native spawn hit the bounded **480-second ETIMEDOUT**, status null, zero stderr,
no parseable JSON or returned modelUsage. **No verdict or approval**. Do not
claim the requested model was independently verified from a returned result.
Do not repeat the completed broad review; next review should target these fixes.

Additional grammar extension at
`d0a5ac163de529cdb6858ae0a0fc150d99a6601b` is also outside that attempted packet.
It rejects tabbed bullets, non-1 ordered paragraph interruptions and FTP
autolinks; actual differential probe and RED/GREEN regression, 75 unit/59
integration pass, typecheck/build/freeze/diff exit 0. Last completed verdict
stays REVISION_REQUIRED until a successful targeted review accepts corrections.

## Owned transport review and owner pause — 2026-10-30

Code reviewed: `4379aa94eda5cd704f7d1a133e21ee87e19b69fe`. Packet 31,568 bytes,
SHA-256 `6b771bc6ec314bb301a5dd5951022b8c612128a4fbd2beb7eabeedfba0dc9671`.
Scope: server.ts/events.ts, their tests, and the related private-server/startup/
bootstrap-test diff from d9f9d75. Existing first-party Claude Max login reverified;
safe mode, tools off, strict empty MCP, settings sources off, no persistence,
removed API/provider overrides, explicit model and no fallback. Native bounded
capture completed exit 0, is_error false; returned modelUsage contains only
**claude-opus-5-5**. Static review; host checks were run by the lead.

**Verdict: REVISION_REQUIRED. No transport or task acceptance.** The review
completed before the requested pause cleanup; no review process remains pending.
The cancellation lookup found no running matching process and killed nothing.

| ID | Reviewer finding | Disposition at explicit owner pause |
|---|---|---|
| T1 Medium | netstat -p tcp may omit IPv6 listeners, so cardinality proof is incomplete | Open. Collect both families (e.g. netstat -ano), retain exact PID/address/port/cardinality checks; add a real regression. |
| T2 Medium | Native crash/external stop can end the event generator normally because state.stopped suppresses failure | Open. Clean return only for caller abort; distinguish unexpected server stop and test the race. |
| T3 Medium conditional | Discovery safety JSON and server start need native effective-config/schema regression proof | Open. Reconcile pinned schema keys/values and read-back before handle issuance; existing full generated source read-back is not a bootstrap regression. update=disable/share=disabled were inspected schema values, not a typo to guess-correct. |
| T4 Low–Medium | Global fetch may honor engine proxy settings and send private Basic auth to a proxy | Open. Use a provably direct loopback transport (e.g. node:http with agent:false); prove proxy bypass for metadata and SSE. |
| T5 Low | once(error), missing stdout/stderr error listeners, and post-greeting stdout accumulation are fragile | Open. Persistent error handlers and explicit bounded post-greeting drain/failure policy. |
| T6 Low | Localized netstat state text and synchronous blocking can fail portability/latency | Track before broader Windows support; fail-closed behavior is not universal-host proof. |
| T7 Low | SSE scan/byte-length work can become quadratic for large fragmented frames | Open. Incremental scan offset and partial-line byte count; meaningful fragmentation test. |
| T8 Low/forward | Duplicate JSON keys need rejection before raw values bind an audit | Open before native audit producer; current JSON is parsed once and no audit authority is issued. |

Reviewer found no defect in greeting parsing, metadata allowlist/redirect refusal,
auth/CORS probes, WeakMap ownership/retirement, duplicate-start sequencing,
PID-handle lifetime around taskkill, response cap/fatal UTF-8, strict SSE fields
or exact-hash legacy migration after privacy verification. These observations do
not override the required changes or accept the full implementation.

Forward obligations explicitly retained: descendants inherit the native server
password and must not receive it when tools are enabled; graceful parent exit
does not prove orphan cleanup (consider a verified Job Object at spawn); cleanup
failure can mask the primary startup error and lacks a regression. No inference,
native tools or onboarding may be enabled before these boundaries are resolved.
HOME/XDG, trusted account/billing/route producer, complete audit, candidate IO and
runner/CAS/survivor proof remain unfinished and unapproved.

Owner explicitly requested a graceful stop and goal pause. No fixes started after
that request; findings, verified checkpoint and exact next work are preserved.

## Lead correction evidence after owner resume — 2026-10-31

Owner resumed. Code `1d53b1b7fd62de24139e40d9d76d6e0d312b7f40`; 86 unit/63 integration,
typecheck/build/freeze/diff pass. No new independent review invocation or verdict.

T1 reproduced against real same-port IPv4/IPv6 sockets, then fixed by querying both
families. T4 reproduced against real environment proxy/CONNECT tunnel with inert
credentials, then fixed using a fresh core HTTP agent; actual metadata/SSE bypass
proxy, redirects fail and abort closes response. T2 actual native probe RED/then
GREEN: external stop is failure, only caller abort is clean. T3 source/test portion
now checks native bootstrap round-trip and config sources before handle issuance,
binds receipt digests/file hash, and revokes old handles on config rewrite. Native
empty-MCP elision was observed and normalized narrowly; missing timeouts and
nonempty injected servers still reject. Spellings disable/disabled were retained
as observed in the pinned API. No claim that source read-back proves tool policy.

All are lead corrections pending targeted acceptance. T5 process IO, T7 fragment
cost, T6 host portability, T8 audit ambiguity, inherited credentials, whole-tree
survivors and cleanup-error masking remain tracked; none is waived by these tests.

### T7 lead correction — 2026-10-31

Code `705c1e6ede0e2485deb0d91463eea2ca0f81dfc9`: fragmented 4 MiB JSON frame,
16-byte chunks, real isolated host-Node child. RED ETIMEDOUT at 10 seconds;
GREEN about 0.2 seconds with the same bound. Incremental new-text scan and
partial-line byte count replace repeated whole-line scanning/counting.
Full 87 unit/65 integration, typecheck/build/freeze/diff and pinned native probe
pass. T7 lead-fixed, independent acceptance pending. T5/T6/T8 and forward
credential/tree/cleanup obligations remain open. No new Opus invocation.

### T5 lead correction — 2026-10-31

Source `e16bd33f5beaec7ee4056c21579e0a0ccdbf04f3`: persistent process/pipe error
listeners, greeting bound before concatenation, explicit post-greeting stdout
failure and bounded stderr drain. Observer failures revoke the owned handle and
request shutdown. Four real-child IO cases pass, including injected repeated
errors on the actual child and pipe emitters; not a native-crash/tree proof.
Full 87 unit/69 integration, typecheck/build/freeze/diff and actual pinned native
probe pass. First RED was missing new observer module; no broader reproduction
claim. T5 lead-fixed pending independent acceptance. T6/T8 and forward lifecycle
obligations remain. No new review invocation or live eligibility enabled.

### F9 partial loader correction / owner stop — 2026-10-31

Source `7c00574de273a264977bb032ef32b7463540df43`: official pinned loader discovery
and compatibility plugin reveal .agents/.claude skill roots outside config.skills.
Explicit project/Claude-discovery disable flags and private HOME-root refusal now
pass actual RED→GREEN boundary tests. Full 88 unit/69 integration and remaining
checks pass; native metadata/permission/SSE probe exits 0. Detailed source links,
hash and limits are in runtime evidence. F9 stays open for actual skill discovery
and complete cache reconciliation. No independent acceptance/new Opus invocation.
Owner requested graceful stop; preserved work and task notes precede goal pause.

## Lead disposition table — 2026-11-01 (Claude Code, Sonnet 5.5)

Single status per finding at base `994d6c2`. "Fixed" means lead-fixed with RED/GREEN or
targeted tests; none is independently accepted. The different-family reviewer closes them.

| ID | Status | Evidence / owner |
|---|---|---|
| I-1..I-5, I-7 | Fixed, pending review | `free-route.test.ts`, `private-runtime.test.ts`; unchanged since 5285aab |
| I-6 | Fixed, pending review | `startup-boundary.test.ts`; plus new copied-auth refusal `UNVERIFIED_RUNTIME_AUTH` |
| F1-F7 | Fixed, pending review | `candidate-content.test.ts`, `packet-policy.test.ts`; F7 duplicate JSON keys deferred (non-blocking, before raw-JSON handoff) |
| F8 | Deferred, non-blocking | digest ordering portability before non-pinned hosts; owner: M4 packaging |
| F9 | Partial, BLOCKING pre-live | compat skill roots refused; actual skill catalog/cache reconciliation remains. Needs live private-server observation with the NO_CHARGE account |
| T1, T2, T4, T5, T7 | Fixed, pending review | `listener-ownership`, `native-server-output`, `direct-loopback`, `transport-bounds` tests |
| T3 | Fixed for source read-back, behavioral policy proof open | native tool execution needs inference (LIVE_BLOCKED) |
| T6 | Deferred, non-blocking | netstat locale/sync latency; owner: M4 |
| T8 | Deferred, non-blocking | duplicate JSON keys in audit; owner: M1-07 audit producer |
| Forward: server password inherited by children | Not applicable in M1 design | worker is tool-less (engine-mediated candidate IO), so no tool children exist; revisit before any tool is enabled |
| Forward: whole-tree survivors | Partly closed | registered-PID tree kill with survivor check (`owned-tree-killed`); native child tree unobserved |
| Forward: cleanup masking primary startup error | Open, non-blocking | owner: M1-02 follow-up |
