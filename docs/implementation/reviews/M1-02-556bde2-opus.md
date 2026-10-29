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
