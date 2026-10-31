# M1-02 — Live route evidence: which flags may come from declarations vs observation

Status: DECIDED 2026-11-01 by the owner (see "Decision" below); implemented in `live-evidence.ts`. Original status: OPEN decision request. Blocks building the trusted LIVE_METADATA fact
producer; deterministic work continues. Not a request to weaken, add or remove any gate. No inference, sign-in,
payment or account action has been performed.

Branch `codex/implementation`, HEAD at time of writing `e5989d7`. Everything the gate consumes is
`RouteEvidence` (`apps/agent/src/workers/opencode/eligibility.ts`). Only caller-supplied (fixture) evidence exists
today; `checkRoute` already refuses LIVE_METADATA unless the executable/schema/profile match the approved runtime.

## What can be produced from live, no-inference observation (proposed, no decision needed)

executable identity, `schemaDigest`, config digest/expected digest and `schemaKeys`/`sourcesVerified` (from
`verifyConfigurationSources` over `/api/config`), `privateServerVerified` (owned listener), live `catalog` and
`catalogDigest`, `allowedProviders`, `account.connected/authMethod` (from `/api/provider` once a credential is injected),
`routes` (from the generated config, one entry per required purpose) and `capabilities.healthy`.

## Fields whose honest source is unclear (the decision)

| Field | Today's only source | Question |
|---|---|---|
| `capabilities.requiredToolsVerified`, `permissionRepliesVerified` | OpenAPI declarations (`inspectCapabilities` is `declarationsOnly`); permission decisions were observed only for synthetic requests | May an operation being declared in the pinned, digest-approved OpenAPI set these true, or must they come from an observed execution? |
| `audit.schemaVerified`, `identitiesAvailable`, `tokensAndCostsAvailable` | The schema declares assistant messages with `model`, `cost`, `tokens`; no message has ever been observed | Same question. If observation is required, the first run is circular (the gate wants audit evidence before any message exists). |
| `closure.*` (`paidSessionCreationRejected`, `paidSwitchRejected`) | Observed FALSE on v2.1.4 (blocker `M1-02-disabled-model-selection.md`) | Confirm that a NO_CHARGE_CAPABILITY account is the intended path, so `closure` may stay false while `billingExposure` carries the proof. |
| `account.entitled` | Not exposed by `/api/provider` metadata | Is owner attestation (recorded in the onboarding authorization) sufficient, or must it be observed? |
| `account.billingExposure` / `billingEvidenceSource` | Owner attestation (`issueProviderAuthorization`: `OWNER_ATTESTED_BILLING_PAGE`, date, account label) | Confirm attestation alone satisfies `NO_CHARGE_CAPABILITY`, and its maximum age. |
| `dataHandling` | Owner-supplied terms record | Required only for COURSEWORK; for SYNTHETIC_PUBLIC the first live run needs none. Confirm. |
| `callGraphComplete`, `routes[].pinVerified` | Generated config pins all purposes; no runtime proof that unpinned delegation is denied beyond config | Is the generated, digest-verified config plus `unpinnedDelegationDenied` from `verifyConfigurationSources` enough? |

## Recommendation (for the owner to accept or change)

1. Declaration-derived flags (`requiredToolsVerified`, `permissionRepliesVerified`, `audit.*`) may be set only from the
   approved OpenAPI digest, AND the engine must independently re-verify the same facts per message at run time
   (already built: `runPrompt` aborts on any cost > 0, foreign model or tool call and records every message). A violation
   revokes the route and blocks further dispatch.
2. First live run: SYNTHETIC_PUBLIC material only (committed fixture packet), a dedicated NO_CHARGE_CAPABILITY account,
   owner attestation with a 24-hour maximum age, closure left false and reported as such.
3. If the owner prefers observation-only for audit evidence, define a zero-cost observation step (for example, a single
   fixed synthetic prompt on the free model under the same gates) whose messages establish the audit flags, and record
   it as the first live action under the same account authorization.

Until one of these is chosen, the producer cannot be implemented without guessing at a gate. What remains blocked:
the live fact producer, `tools/runtime/smoke-free.mjs`, the first live run and the M1-07 live cases.

## Decision (owner, 2026-11-01)

Option 1 accepted: declaration-derived flags (tools, permission replies, audit schema) from the digest-approved OpenAPI plus the per-message tripwires in
`runPrompt`; first live run on SYNTHETIC_PUBLIC fixture material only; owner billing attestation (max age 24 h, older degrades billing to UNKNOWN);
closure left false. The owner also stated they will set up the dedicated account. Implemented as `live-evidence.ts` (pure builder, 4 unit cases,
mutation-checked) and `live-evidence-reader.ts` (metadata-only reads). Observed against the real pinned server with no credential
(`tools/runtime/probe-live-evidence.mjs`): sources/policies/integrations/pinning/audit/tools flags true, catalog 8 models, account unconnected,
closure false. Note: `account.checkedAt` must be within 60 s (observation), distinct from the 24 h attestation age.
