# Proposed shared runtime contracts

**Status: Released for implementation on 2026-10-29 (plan commit `99b47e9`).** Revises P1 after the actual [Opus review](reviews/66d321c-opus.md) (P2), with P3 corrections recorded in the [final reconciliation](reviews/1abc99e-final-reconciliation.md). The interfaces needed for M1 are implemented; the rest are designs for later milestones. Check the code before relying on one. Source: SDD §§2–6, 8.

> **Provider update (2026-12-10):** [DECISIONS section 7](../DECISIONS.md#7-ai-provider-choice-2026-12-10) overrides any text below that prefers
> ChatGPT web chat or requires OpenCode. Any capable provider the student enables may do the work. OpenCode-specific checks apply only when
> OpenCode is used.

**Ownership:**
- M1-01: types, migrations, canonical states, attempt fencing and the engine side of IPC.
- M1-02: the private OpenCode runtime and the DPAPI helper.
- M1-03: CandidateContent.
- M1-05: Readiness Policy.
- M1-06: Electron spawn/attach/supervision.
- P-01: the provider-neutral interface, settings and job runner. It generalizes `RouteRequest` and `EligibleRoute` without weakening their checks.

Later tasks extend these compatibly.

**Fact labels used below:**
- **[verified]**: observed on the development machine (OpenCode v2.1.4, Node v24.19.0, Windows 11 Pro), recorded in BASELINE.
- **[schema]**: declared by the installed OpenCode OpenAPI schema; behavior unproven.
- **[proposed]**: an implementation choice.
- **[gate]**: must be proven in the owning task before it is relied on.

## Identity, state and durable records

All records have profile scope, stable local ID, created/updated timestamps and schema version. Store UTC instants plus original timezone/date-only semantics; unknown dates remain nullable. External identity includes provider, verified account, course, surface and native ID. Content hashes detect revisions, not identity. Imported sources have explicit import IDs, origin labels and observation time, never fabricated Classroom IDs.

| Logical record | Required implementation content |
|---|---|
| AccountSource / observation | Native identity or import identity; URL if genuine; raw snapshot reference/hash; observed time; permission, freshness, pagination and per-surface coverage; parent links |
| Obligation / RequirementRevision | Stable task/project linkage; formal/inferred origin; immutable revision; source spans/page references; deliverable criteria, due semantics, confidence, conflicts, policy/human requirements |
| Project / ContextEntry | Course/account scope; dependencies; current instructions/decisions; next safe action; sourced student/course/project context with correction/tombstone history |
| WorkOrder / Checkpoint | Requirement revision; canonical state; selected route; current_attempt_id and monotonic attempt_seq; retry schedule; completed steps/files; pause/ownership epoch; structured next action; usable outputs/errors |
| WorkerCapability / RouteEvidence | Installed executable/version/hash; private server identity; config-source/effective-policy digest; provider/account/model, all cost tiers and reachable-agent pins; billing exposure; dataHandling; evidence freshness, exclusions and per-message audit |
| DocumentGrant / PacketManifest | Standing grant scope, provider/school rules, exclusions, selected original/extracted file hashes, source provenance, destination identity and transfer result |
| Artifact / VerificationReport | Immutable version/path/hash/type; requirement revision; parent artifact; ownership epoch; structural/render/rubric/citation/calculation/code findings with evidence locations and limitations |
| HumanAsk | Specific missing fact/action/authorization, reason, relevant task, safe continuation and effect of no answer; actual answer provenance |
| SubmissionPolicy / Approval | LOCAL_ONLY default; explicit configured account/course/task/destination scope, types, timing, roles/policy; revision/revocation; exact artifact hash and requirement revision for review approval |
| SubmissionAttempt / Receipt | Durable intent ID; exact policy/version, destination/account, artifact hashes, requirement revision; preflight; mutation phase; uncertain/reconciled status; remote identifiers/status/time/file-version evidence |

Store raw secrets in an OS-protected credential facility under the trusted adapter's authority, never project files, logs, prompts or packet manifests. Database stores secret references only. Multi-profile support must either be correctly isolated or explicitly disabled in v1; never claim secure switching while sharing active credentials.

## Proposed interfaces

Use TypeScript discriminated results and validated JSON at process boundaries. IDs below resolve only within the authenticated profile. Names can change together in code and plan; semantics cannot silently drift.

```ts
ingestObservation(input: SourceObservation): Promise<ObservationRef>
interpret(observationIds: string[], priorRevisionId?: string): Promise<RequirementRevision>
enqueueWork(projectId: string, requirementRevisionId: string): Promise<WorkOrderRef>
checkRoute(request: RouteRequest): Promise<EligibleRoute | RouteBlocked>
buildPacket(workOrderId: string, routeId: string): Promise<PacketManifest>
runWorker(request: WorkerRunRequest): AsyncIterable<WorkerEvent>
verifyArtifact(request: VerifyRequest): Promise<VerificationReport>
publishCandidate(request: PublishRequest): Promise<ArtifactRef | PublishConflict>
checkpoint(request: CheckpointWrite): Promise<CheckpointRef>
requestControl(command: ControlCommand): Promise<ControlResult>
preflightSubmission(request: SubmissionRequest): Promise<PreflightPass | SubmissionBlocked>
executeSubmission(intentId: string): Promise<SubmissionOutcome>
reconcileSubmission(attemptId: string): Promise<SubmissionOutcome>
```

`RouteRequest`: mode, task capabilities, profile, allowed destinations and account. `EligibleRoute`: route ID, expiry, version/config digest and complete cost/permission evidence. `RouteBlocked`: reason such as UNKNOWN_COST, NO_ELIGIBLE_MODEL, UNVERIFIED_CONFIG or EGRESS_DENIED. Expired evidence/config changes require recheck before inference. Capability discovery must be non-inference until eligibility is established.

`WorkerRunRequest`: work-order/attempt IDs, fencing token, eligible route ID, packet manifest ID, private workspace, checkpoint and requested output. `WorkerEvent`: ordered progress/artifact/checkpoint/error/usage/done variants with attempt ID and sequence. Logs and model messages are untrusted; validate paths/types/limits and redact secrets. Usage is nullable with provenance, never guessed.

`VerifyRequest`: candidate hash, type, requirement revision, policy and relevant source references. `VerificationReport`: criterion results PASS/FAIL/UNKNOWN with located evidence, structural findings, render references, facts/citations/calculations, reviewer identity and limitations. UNKNOWN cannot masquerade as a passed mandatory criterion. Useful partial work remains accessible even when not ready.

`PublishRequest`: staging path/hash, expected requirement revision, attempt ID/seq, ownership epoch and prior artifact. Identity/ownership/journal mismatch returns typed PublishConflict and retains candidate. With those guards satisfied it returns ArtifactRef with `{artifactId,versionId,sha256,requirementRevisionId,readiness}`; readiness is PREPARED_PRIVATE or DRAFT_INCOMPLETE per Readiness Policy v1. Quality failure does not masquerade as an identity conflict or destroy drafts. `ControlCommand` includes pause/resume/cancel, takeOver/handBack, requestRevision, correctRequirement and answerAsk with canonical transition/expected-version guards.

`SubmissionRequest`: artifact version/hash, requirement revision, policy revision, destination and approval reference when required. `SubmissionOutcome` uses canonical persistent states SUBMITTED_VERIFIED(receipt), SUBMISSION_UNCERTAIN(attempt), SUBMISSION_UNSUPPORTED(reason), WAITING_SUBMISSION_AUTH(reason), BLOCKED(reason), or MANUAL_HANDOFF. The executor alone emits SUBMITTED_VERIFIED after remote verification; worker events cannot. Short API/UI labels VERIFIED, UNCERTAIN, UNSUPPORTED and NEEDS_AUTH/WAITING_AUTH map explicitly to these enum values; they are not additional database states. Source reauthorization uses WAITING_SOURCE with reason NEEDS_AUTH.

## Transactions, queue and recovery

- Engine is the single SQLite writer initially. Use migrations, foreign keys, unique scoped external identities and transactions; WAL/busy-timeout settings must be tested with the selected driver. Avoid distributed locks.
- M1-01 creates `current_attempt_id` and monotonically increasing `attempt_seq`. Every event, checkpoint and publish uses compare-and-swap against both, requirement revision and ownership epoch. Engine singleton is acquired by successful pipe listen; no inter-engine leases. Restart increments/fences the interrupted attempt before reconciliation. M2 adds child heartbeat timeouts only. Stale attempts cannot publish/submit; uncertain external mutation is reconciled before retry.
- **Canonical enums** (single source in `packages/contracts/src/states.ts`; UI labels map onto them; no other persisted state values):
  - `WorkOrderState` = DISCOVERED, UNDERSTANDING, READY_TO_PREPARE, PREPARING, VERIFYING, PREPARED_PRIVATE, DRAFT_INCOMPLETE, WAITING_SOURCE, WAITING_MODEL, WAITING_BROWSER, NEEDS_YOU, PAUSED, CANCELLED, RETRYING, FAILED, STALE. Every waiting/blocked value carries an explicit reason and next action.
  - `ArtifactReadiness` = PREPARED_PRIVATE, DRAFT_INCOMPLETE.
  - `SubmissionState` = AWAITING_SUBMISSION_REVIEW, SUBMISSION_ELIGIBLE, SUBMISSION_PENDING, SUBMITTING, SUBMITTED_VERIFIED, SUBMISSION_UNCERTAIN, SUBMISSION_UNSUPPORTED, WAITING_SUBMISSION_AUTH, MANUAL_HANDOFF, BLOCKED.
  - `READY_FOR_REVIEW` is a UI projection (or a configured review gate on submission only), never a WorkOrder barrier.
  - SDD §4 lists representative states. DRAFT_INCOMPLETE, CANCELLED and BLOCKED are the plan's explicit extensions for readiness, user cancel and preflight refusal.
- Submission state is independent of local preparation. Authorization revocation, source change or file change invalidates pending eligibility.
- Enforce one active attempt per work revision and deduplicate enqueue by project/revision/action. Keep attempt history; retry errors use bounded backoff and refresh, not infinite loops. Reasoning depth is adaptive; a safety retry limit does not impose a universal cap on substantive revisions.

## Files, ownership and publication

Proposed runtime profile root: OS user-data directory selected at setup, outside the repository. Per-project folders hold `PROJECT.md`, `requirements.md`, source snapshots, `work/`, immutable `artifacts/<version>/` and `checks/`. A packet contains only scoped relevant files; full originals may accompany extraction when eligible and necessary.

Workers write private candidate directories, not the user's current final file. Validate resolved paths/reparse points, reject traversal, refuse arbitrary executable/open URLs from worker output. Limit worker access with actual tool/OS boundaries; cwd alone is not confinement. Arbitrary shell plus ambient network/secrets is not an acceptable default.

Publish through staging → durable manifest/journal → atomic same-volume rename → database commit. Database and filesystem are not one transaction: startup reconciles journal entries, verifies hashes and retains/quarantines orphan candidates. Never mark a file published before it exists. Backups/version history precede replacement. Disk-full/access-denied paths preserve earlier versions.

Takeover sets a durable ownership epoch and cancels/fences pending publication. Hash-check user-edited files before every publish and submission, including changes made while app was closed. Hand-back records the new baseline; it never implicitly grants school submission authority. Requirement changes create new immutable revisions and scope stale checks to affected artifacts.

## Capability separation and IPC

Engine exposes narrow queries (today/project/artifact/source/capabilities) and validated commands. Electron renderer uses context isolation, sandbox, no Node integration and a small preload bridge; main resolves allowed local artifact paths and opens them through trusted handlers. Authenticate current-profile IPC clients and reject unauthorized/cross-profile messages. Renderer/worker cannot submit arbitrary file paths or gain generic shell execution.

Source reader receives read-only auth references and supports only declared read operations. Browser workers receive a permitted task-chat surface, never a school authenticated mutation surface. Submission credentials/functions stay in a separately protected trust boundary. An untrusted source requesting new permissions is data, not an instruction.

## Evidence record

Proposed sanitized milestone evidence file: `docs/implementation/evidence/M<N>-<date>.md`, created only after execution. Fields: plan approval commit; implementation commit; task IDs; OS/tool versions; exact commands/exit status; deterministic/live/mock classification; sanitized packet hash; local private artifact/report paths and hashes; restart/failure sequence; observed result; remaining limitations. Do not commit secret-bearing environment/config, full coursework, personal records or private screenshots.

## Private OpenCode runtime and RouteEvidence v2

Implementation binding: an engine-issued EligibleRoute includes the entire fact
snapshot digest and executable/schema identity plus the exact request's material,
document profile/project/revision/hash scope, public-grant digest, modalities and
context requirement. Public-test grants are opaque engine handles, not strings or
source metadata. Fixture handles never authorize live dispatch. Refresh facts and
issue a new route before dispatch; old snapshot/request mismatches fail closed.

M1-02 must establish this preventative boundary before inference. Default shared per-user service is forbidden for coursework. Every command goes through one wrapper requiring either `api/run/stats --standalone` or a verified app-owned private `serve --stdio` connection; `--server` may target only that owned server, never an arbitrary URL. `serve` is a dedicated process and does not take `--standalone`. Prefer its stdio transport after verifying framing, authentication and abort semantics; otherwise use authenticated ephemeral loopback with no public binding/CORS exposure. No bare client spawn, global service start/stop or developer launcher is permitted.

Set XDG_CONFIG_HOME, XDG_DATA_HOME, XDG_STATE_HOME, XDG_CACHE_HOME and OPENCODE_DB under `<profile>/opencode-runtime/`, outside worker roots. Set generated OPENCODE_CONFIG/OPENCODE_CONFIG_DIR explicitly. Use a minimal environment; remove inherited model/provider/helper keys and plugins. Resolve the real executable (Windows npm shims may not be visible on PATH); bind its version/hash. Unknown version or upgrade invalidates eligibility.

Read `/api/config` on that exact private server, verify all source paths and normalized effective configuration/policies, and detect system `%ProgramData%\opencode` and remote Console policy sources. Do not assume XDG suppresses these higher authorities. Only compatible explicit sources pass. Disable auto-update/sharing, formatter/LSP hooks and implicit integrations for M1 using verified installed keys. Config-source path checks alone do not prove effective policy.

Catalog/API responses may wrap data as `{location, data}`; validate installed schema rather than assuming bare arrays. Use `/api/model`, `/api/provider`, `/api/agent` and OpenAPI capability data, with version-specific adapters. A catalog entry or `enabled:true` does not prove a connected provider, account entitlement or usable tools. Never infer hidden agents are absent because `/api/agent` returns an empty list.

`RouteEvidence` fields and gate sequence:

| Gate | Evidence / rejection rule |
|---|---|
| Server/config | Owned server/executable identity; profile roots; all config sources/effective digest; inherited/system/Console checks. Drift or unknown precedence → UNVERIFIED_CONFIG |
| Model price | Nonempty cost-tier array; every tier has numeric exact zero input, output, cache.read and cache.write. Recognize tier selectors separately from charges; any missing/unknown charge field or conflicting source → UNKNOWN_COST; any positive price → PAID |
| Account | Actual connected provider/account, auth method and checked-at; billingExposure = NO_CHARGE_CAPABILITY / EXPOSED / UNKNOWN, with payment/credit/auto-reload evidence source. UNKNOWN is treated as exposed; never collect card details. No connected account → WAITING_MODEL, not eligible |
| Call graph | Root/session model plus explicit model pins on every reachable build/general/explore/subagent and compaction/title/summary/other maintenance route. Verify installed keys are honored. Disable unreachable/unneeded agents; deny dynamically unpinned delegation. Unpinnable/undisablable hidden route → block |
| Hard policy | Verify provider.use, integration.use and tool.use precedence/semantics. Deny unused providers, MCP/plugins/skills, websearch/webfetch and implicit paid fallbacks. Provider allowlists are not model allowlists. For mixed paid/free provider with exposed/unknown billing, block unless every reachable selection is preventatively confined before requests; post-run audit cannot substitute |
| Data handling | `dataHandling = {retention, training, region, sourceUrl, checkedAt, accountTier, unknownFields}`; broker matches course/provider/DocumentGrant restrictions. Owner answered: unknown retention/training terms block real coursework until verified. Explicitly synthetic, non-personal/public test material may use its separately recorded test grant; no mislabeling de-identified private coursework as public |
| Capabilities | Task-required tools/modalities/context, allowed destinations and observed health. No inferred quota/entitlement |
| Expiry | Revalidate at server start, config/version/account change, catalog expiry, model failure and immediately before dispatch; selected route ID binds the full digest. M1 initial bounds: account proof at most 60 seconds old; data-handling terms at most 24 hours old, invalidated on account/tier change; future timestamps do not qualify. Unknown retention/training literals are not verified terms. |

### v2.1.4 config surface (generated runtime config sets every key explicitly)

**Source.** [schema] from `Config.InfoEncoded` in the installed `/openapi.json`, read on an isolated `--standalone` server with zero providers and no inference.

**Unclassified keys.** Any key in a newer schema that is missing from this table makes the configuration UNVERIFIED_CONFIG until it is classified here.

**Proof of effect.** "Off" means the value proven effective via `/api/config` in M1-02. Where proof is impossible without inference, the event audit must show no corresponding messages.

| Key(s) | Runtime value for M1 coursework | Why |
|---|---|---|
| `$schema` | Empty string; no schema URL is fetched by the engine | M1-02 installed-schema compatibility classification (2026-10-29): declared metadata, not an inference or tool capability; unknown other keys still block |
| `model`, `default_agent` | Approved FREE model; a pinned primary agent | No implicit default ([verified]: the machine default resolves to a paid OpenRouter model) |
| `agents.<id>.{model,disabled,permissions,steps}` | Pin `model` on every reachable agent; `disabled: true` on unused agents; deny-by-default permissions | [schema] declares per-agent `model` and `disabled`; hidden maintenance routes still need audit proof |
| `providers.<id>.models.<id>.disabled` | `true` for every catalog model of an allowed provider that is not all-tier FREE | [schema] model-level control. This is the catalog-closure mechanism below |
| `compaction` (+ provider/model `settings.compaction`) | Leave enabled only if its model is pinned/closed; otherwise disable auto-compaction | [schema] `Session.Message.Compaction.Completed` carries `model` and `cost`, so it is auditable |
| `warming` (`prompt`, `interval`, `duration`) | Absent/off | May issue background requests; treated as an inference route |
| `share`, `update`, `enterprise` | Sharing off; auto-update off (version change re-gates); no Console/enterprise source unless detected and compatible | Egress, version drift, higher-authority policy |
| `websearch`, `references`, `instructions` (remote), `mcp`, `plugins`, `skills`, `commands` | Off/empty; deny by `policies` as well | Network egress and unaudited code/tools |
| `lsp`, `formatter`, `watcher`, `snapshots`, `worktree` | Off unless proven harmless for the workspace | Implicit child processes and file access |
| `permissions`, `policies` | Workspace-only file tools; deny shell/web/integrations; `provider.use` deny `*` then allow approved providers | Hard controls; global/system/Console precedence checked |
| `experimental`, `tool_output`, `media`, `username`, `shell` | Explicit minimal values | No silent defaults |

### Catalog closure and the first-observation rule

**Catalog closure** ([proposed] preventive control; [gate] in M1-02) makes the reachable model set provably free before any inference:

1. `policies.provider.use` allows only the approved providers.
2. `providers.<id>.models.<id>.disabled` disables every non-FREE model of those providers.
3. Then, without inference, assert:
   - every model `/api/model` reports as usable is all-tier FREE;
   - `/api/model/default` resolves inside that set;
   - `session.create` + `session.switchModel` to a disabled paid model is rejected.

A hidden agent that ignores its pin can then only reach FREE models. Without closure, a provider-level allowlist is not a model allowlist.

**First-observation rule.** Hidden-route behavior (title/summary/compaction or any internal agent) can only be observed during inference. The first live run is therefore permitted only when:
- catalog closure passes; or
- every allowed provider account is NO_CHARGE_CAPABILITY, so a misroute fails instead of billing.

Otherwise the route stays BLOCKED. "Run once and check the audit" is never permitted on an EXPOSED/UNKNOWN account. M0-01 recommends a runtime provider account with no payment method or credit as the simplest way to satisfy this rule.

M1 policies allow only scoped file read/write/edit needed for CandidateContent; shell, web, MCP, plugins, skills, credential/runtime/profile-store reads and arbitrary external-file access are denied. Any unexpected permission ask receives deny within a bounded timeout, is logged and cannot hang noninteractive work. Agent permissions and effective hard policies both need tests; policy syntax examples are not enforcement proof. A denial at binary/tool level without usable path scoping requires an app-mediated workspace tool or a blocked route, not cwd-only confinement.

Subscribe to events for parent, child and maintenance sessions. Persist actual provider/model, tokens/cost when exposed and their source, per message and session tree. Abort/fence/block on unapproved model, nonzero cost, missing required identity or config drift. This audit is detective only: a billable call cannot be undone. Cross-check private-profile `stats --standalone --cost --json` where supported, scoped to run/session baseline delta; exclude unrelated sessions. No stats/event field availability is assumed until inspected in M1-02/03. Missing required audit coverage prevents a live proof claim.

Onboarding connects the runtime's own data profile, never copies global auth/session DB. Use supported isolated login or a secret-store key injected only into the private server, with explicit user authorization and verified destination/data terms. Read-only metadata is not permission to sign in, accept terms, add credits or alter Console policies. Show connected / no eligible free route / needs connection / billing exposure unknown / data terms unknown in Model access.

## CandidateContent v1

These contracts are implemented in `packages/contracts/src/candidate.ts` and `packages/contracts/schemas/`. JSON schemas use draft 2020-12, reject additional properties and bound sizes; supply positive/negative fixtures. Artifact generators accept only validated data.

- `content.md`: UTF-8, constrained H1–H3, paragraphs, lists, pipe tables and citations `[@refId]`; no raw HTML, embedded scripts/macros, remote image fetches, includes or arbitrary file URLs. Stable section IDs come from progress metadata; reject duplicate/unknown sections and malformed table rows. Unsupported constructs yield validation failure rather than silent loss.
- `references.json`: `{schemaVersion:1, references:[{id,packetReferenceId,title,locator}]}`. IDs are unique and citation IDs resolve to entries whose packetReferenceId exists in the trusted packet. Title/locator are data; worker cannot introduce an unsourced trusted URL. For M1 all reference text is supplied in the synthetic packet; no web tools are needed.
- `progress.json`: `{schemaVersion:1, requirementRevisionId, outline:[{id,title}], completedSections:[{id,contentHash}], openIssues:[{criterionId,reason}], lastStage, nextAction}`. Validate revision and hashes against actual content; a claimed completed section is not trusted if absent. Atomically checkpoint after each completed section. Fresh session receives packet/current content/progress and preserves completed sections unless a scoped revision calls for changes.

Normative proposed schema for the two JSON files (split `$defs.references` and `$defs.progress` into the named files in M1-03). Dynamic packet-ID/revision/hash membership and Markdown grammar validation supplement JSON Schema; schema validity alone cannot prove provenance.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "oneOf": [{"$ref":"#/$defs/references"},{"$ref":"#/$defs/progress"}],
  "$defs": {
    "id": {"type":"string","pattern":"^[A-Za-z0-9_-]{1,96}$"},
    "hash": {"type":"string","pattern":"^[a-f0-9]{64}$"},
    "references": {
      "type":"object","additionalProperties":false,
      "required":["schemaVersion","references"],
      "properties": {
        "schemaVersion":{"const":1},
        "references":{"type":"array","maxItems":500,"items":{
          "type":"object","additionalProperties":false,
          "required":["id","packetReferenceId","title","locator"],
          "properties":{
            "id":{"$ref":"#/$defs/id"},"packetReferenceId":{"$ref":"#/$defs/id"},
            "title":{"type":"string","minLength":1,"maxLength":1000},
            "locator":{"type":"string","maxLength":2000}
          }
        }}
      }
    },
    "progress": {
      "type":"object","additionalProperties":false,
      "required":["schemaVersion","requirementRevisionId","outline","completedSections","openIssues","lastStage","nextAction"],
      "properties": {
        "schemaVersion":{"const":1},"requirementRevisionId":{"$ref":"#/$defs/id"},
        "outline":{"type":"array","minItems":1,"maxItems":200,"items":{
          "type":"object","additionalProperties":false,"required":["id","title"],
          "properties":{"id":{"$ref":"#/$defs/id"},"title":{"type":"string","minLength":1,"maxLength":500}}
        }},
        "completedSections":{"type":"array","maxItems":200,"items":{
          "type":"object","additionalProperties":false,"required":["id","contentHash"],
          "properties":{"id":{"$ref":"#/$defs/id"},"contentHash":{"$ref":"#/$defs/hash"}}
        }},
        "openIssues":{"type":"array","maxItems":500,"items":{
          "type":"object","additionalProperties":false,"required":["criterionId","reason"],
          "properties":{"criterionId":{"$ref":"#/$defs/id"},"reason":{"type":"string","minLength":1,"maxLength":2000}}
        }},
        "lastStage":{"enum":["UNDERSTANDING","READY_TO_PREPARE","PREPARING","VERIFYING"]},
        "nextAction":{"type":"string","minLength":1,"maxLength":2000}
      }
    }
  }
}
```

When splitting schemas preserve shared id/hash definitions and set each file's root `$ref` to its intended definition; never validate a defs-only root. Enforce `content.md` through an AST allowlist and exact table-column/section/citation checks; size follows task/route capability, not a blanket tiny prompt policy. Unknown constructs fail with located errors. M1-03 tests malformed JSON/unknown properties, duplicate IDs, unknown citations, mismatched section hashes and resume duplication; M1-04 tests roundtrip without silent loss.

M1 fixture specifies a 900–1,100 word comparison (body excludes references), two sourced positions, evidence-backed comparison, one table with header and at least three body rows, conclusion and at least three packet references. Rubric criterion IDs and source spans are explicit. It contains no personal/human-only claims. This is the first test assignment, not a universal coursework template.

## Readiness Policy v1 and publication

Freeze check class/mandatory status in the requirement revision before generation; never downgrade a failed mandatory check to make a candidate ready. All reports locate evidence and distinguish PASS/FAIL/UNKNOWN. `publishCandidate` can version either PREPARED_PRIVATE or DRAFT_INCOMPLETE if identity/ownership/journal checks pass; publication of an incomplete draft never confers readiness/submission eligibility.

| Class | M1 rule | Readiness effect |
|---|---|---|
| Mandatory deterministic | Valid candidate/schema; editable DOCX opens; all pages render; required sections/word band/table cells preserved; all citations bound to supplied references; no missing claimed file; deterministic detected overflow/blank unintended page/split row violation | Any FAIL or UNKNOWN blocks PREPARED_PRIVATE |
| Mandatory rubric | Every explicit mandatory criterion has located substantive coverage and required fact/calculation/source evidence | Any FAIL or UNKNOWN blocks readiness; missing human evidence/policy cannot be waived |
| Visual confidence | In addition to mandatory measurable layout checks, eligible free vision review when available; otherwise manual inspection for development evidence and runtime visual confidence UNKNOWN, disclosed | An unavailable subjective visual review alone is nonblocking; a detected material readability/overlap defect is a mandatory failure. UNKNOWN never counts as visual PASS |
| Advisory | Style/flow preferences not required by current rubric | Does not block; findings stay visible |

Readiness means every mandatory item passes at current revision/hash. PREPARED_PRIVATE may carry disclosed nonmandatory uncertainty; it does not claim independent visual certification or submission. DRAFT_INCOMPLETE remains visible/editable with failed/unknown items and next action. Optional student review is not a substitute for the engine's mandatory checks.

Track the set of unresolved mandatory items (FAIL and UNKNOWN). Two consecutive content revisions that remove no unresolved item and add no verified evidence trigger a resumable nonprogress checkpoint; save findings and choose a genuinely different eligible strategy, request a genuine missing fact or wait. Useful progress resets the counter; changed requirements start a new scope. This limits repetition, not total revisions/agents or useful additional research. M2-02 uses this rule without changing its adaptive-quality promise.

## Engine runtime, secrets and authenticated IPC

Selected topology: ship a separately bundled, pinned Node 24 `node.exe` with `node:sqlite` ([verified] on v24.19.0: WAL, reopen and CAS update under `node --test` with native TypeScript stripping); development uses the same engine runtime version, and packaging verifies SQLite/WAL in that binary. Student machines need no system Node or Electron-native SQLite module. Record bundled binary provenance/licenses/hash. M1-01 may use verified local Node v24.19.0 for development; bundled production binary must pass the same checks before M4 release. A switch to ELECTRON_RUN_AS_NODE/rebuilt native driver is an explicit reviewed dependency change, not an implicit assumption.

M1-01 selections in the committed manifest/lockfile: TypeScript 7.0.2 and
@types/node 24.10.1; Electron 45.1.0 is selected metadata only, with actual desktop
installation/attach/E2E validation owned by M1-06. Development staging copies the
pinned host Node and explicitly leaves production provenance/licenses unverified.

Electron main spawns the engine detached with profile-root argument and narrow inherited environment. Electron main/tray supervises with backoff while present; closing the window does not exit it. If main dies, the engine continues but has no restart supervisor until next app launch; next main attaches or restarts it. Do not claim an OS service or perpetual supervision. Explicit Quit checkpoints/stops engine and child trees. Login startup arrives in M4; M1 OS-restart proof uses manual relaunch.

Named pipe `\\.\pipe\academic-agent-<profile-hash>` plus a cryptographically random per-engine-launch token in a current-user-private file. Successful listen owns the singleton ([verified]: a second Node `listen` on the same pipe name fails with EADDRINUSE while the first keeps serving); a second engine never rotates an active token. Main reads private endpoint record, sends random client nonce and requires server proof HMAC(token, server-role/profile/launch-id/client-nonce/server-nonce), then sends distinct client-role proof. No plaintext token over pipe, nonce reuse or private data before mutual authentication; enforce expiry, constant-time comparison, bounds/rates and profile/launch identity. A prebound unauthenticated pipe cannot obtain token/data or convince main to attach. Node default pipe descriptor is not a custom DACL; verify profile-file Windows ACLs and fail visibly on prebinding. Same-user malicious processes are outside at-rest threat model; worker tools are denied pipe/token/profile roots.

Selected engine secret mechanism: Windows DPAPI CurrentUser through .NET `ProtectedData`.

The helper is the inbox Windows PowerShell 5.1:
- Resolve it from `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe`, never PATH.
- Spawn it with argument array `-NoLogo -NoProfile -NonInteractive -EncodedCommand <fixed base64 UTF-16LE script>`.
- The script runs `Add-Type -AssemblyName System.Security`, reads a base64 payload from stdin, calls `Protect`/`Unprotect` with scope `CurrentUser`, and writes base64 to stdout.
- The script text is a constant in `apps/agent/src/secrets/dpapi.ts`. It contains no secret and is never assembled from data.

[verified] with inert bytes: the round-trip succeeds, the 246-byte blob contains no plaintext, and the session runs in `FullLanguage`.

Failure handling: Constrained Language Mode, a missing PowerShell, or a nonzero exit returns `SECRET_STORE_UNAVAILABLE` and blocks onboarding. There is no fallback. Never interpolate secrets into command strings, process arguments, files or logs. Protected blobs reside under the private profile, DB holds references. Verify helper availability/roundtrip/other-user failure on Windows before source/provider onboarding; no silent plaintext fallback. DPAPI does not protect against another malicious process under the same Windows user or an already-authorized model egress; those are separate boundaries. Electron safeStorage is not called from the Node engine. Credential buffers/child env are minimized and cleared when feasible.

## Canonical transitions and control

All transitions are transactional and record actor, prior/new state, reason, checkpoint and current revision/attempt_seq. Invalid transitions return typed conflict. Authentication and readiness rules are not model-overridable.

| WorkOrder from → to | Trigger / actor | Persist / guard |
|---|---|---|
| DISCOVERED → UNDERSTANDING | Engine schedules changed authorized observation | Evidence IDs and requirement revision |
| UNDERSTANDING → READY_TO_PREPARE | Engine validates interpreted requirements | Source spans, policy/human constraints |
| READY_TO_PREPARE → PREPARING | Engine claims attempt after all route/packet gates | New attempt ID/seq, ownership epoch and digest |
| PREPARING → VERIFYING | Runner produces validated candidate | Candidate hashes and progress; current attempt CAS |
| VERIFYING → PREPARED_PRIVATE / DRAFT_INCOMPLETE | Trusted verifier/publisher applies Readiness Policy | Immutable artifact and report, journal completion |
| Active/ready → WAITING_SOURCE / WAITING_MODEL / WAITING_BROWSER / NEEDS_YOU | Engine detects specific missing capability/fact | Reason, prior checkpoint and next safe action |
| WAITING_* / NEEDS_YOU / FAILED / RETRYING → saved runnable stage | Engine on resolved condition (for NEEDS_YOU: a genuine `answerAsk`) and policy recheck | New attempt fencing before retry; no implicit permission |
| Any nonterminal local state → PAUSED | User control | resumeState, checkpoint, increment attempt_seq; stop dispatch |
| PAUSED → saved runnable stage | User resume after revalidation | Current source/ownership; old callbacks remain fenced |
| Active/ready → CANCELLED | User cancel | Fence/abort; retain files/checkpoint; no auto-resume |
| Prepared/active → STALE | Source change or ownership/hash conflict | New revision or conflict reference; retained prior output |
| STALE/DRAFT_INCOMPLETE → READY_TO_PREPARE | Engine scoped revision or user request | Parent artifact and unresolved criteria |
| Active → FAILED / RETRYING | Engine classifies error | Actual error, retry-after/budget; no false completion |

Pause: stop new dispatch immediately; request a checkpoint/abort of active model session, wait at most 5 seconds for bounded orderly stop, then kill owned Windows process tree and fence late output. A useful late candidate may be quarantined for later verification but cannot publish. Cancel is non-auto-resumable; resume from CANCELLED creates an explicit new order. Takeover additionally increments ownership epoch and hands editable file control to the user. M1 requestRevision enqueues a new work order on the same current requirement revision with notes/parent artifact and a sibling candidate; M2 adds source-change reconciliation/history UX.

| SubmissionAttempt from → to | Trigger / actor | Persist / guard |
|---|---|---|
| No attempt → AWAITING_SUBMISSION_REVIEW | Engine sees eligible review-mode prepared artifact | Exact file/revision/policy/target; preparation already complete |
| No attempt/review → WAITING_SUBMISSION_AUTH / SUBMISSION_UNSUPPORTED / MANUAL_HANDOFF | Trusted preflight | Actual missing authority/unsupported route, retain local work |
| Approved review or AUTO_SUBMIT → SUBMISSION_ELIGIBLE | Trusted preflight | Every authoritative fact passes; current exact approval if needed |
| SUBMISSION_ELIGIBLE → SUBMISSION_PENDING → SUBMITTING | Executor commits intent, repeats preflight, begins mutation | Snapshot SHA-256/MD5, target/phase/attempt ID before request |
| SUBMITTING → SUBMITTED_VERIFIED | Executor verifies native receipt | Native account/task/file/version/status evidence |
| SUBMITTING → SUBMISSION_UNCERTAIN | Timeout/crash/unknown remote result | Intent/phase retained, no blind retry |
| SUBMISSION_UNCERTAIN → SUBMITTED_VERIFIED / MANUAL_HANDOFF | Trusted reconciliation | Verified exact remote outcome or explicit unresolved handoff |
| SUBMISSION_UNCERTAIN → SUBMISSION_ELIGIBLE | Trusted reconciliation proves authoritative non-occurrence (destination-native evidence that no attachment/turn-in exists for this attempt) | Full new preflight and current approval before any retry; timeout alone never qualifies |
| Eligible/pending/review → BLOCKED / AWAITING_SUBMISSION_REVIEW | File/source/policy/role changes | Invalidate prior approval; new preflight and exact review as needed |

Revocation/pause before mutation stops it. During possible remote success, abort cannot erase the action: persist SUBMISSION_UNCERTAIN and reconcile; never turn pause/cancel into an automatic retry. LOCAL_ONLY creates no submission intent. Historical receipts remain attached only to the artifact version actually delivered.
