# M0 — Independent prerequisite and capability tracks

**Status: Released for implementation on 2026-10-29 (plan commit `99b47e9`).**

> **Provider update (2026-12-10):** [DECISIONS section 7](../../DECISIONS.md#7-ai-provider-choice-2026-12-10) overrides any text below that prefers
> ChatGPT web chat or requires OpenCode. Any capable provider the student enables may do the work. OpenCode-specific checks apply only when
> OpenCode is used.

**Goal:** Surface external account/interface blockers early without delaying M1 code or pretending setup grants authority. These four tracks are independent and can overlap in time; no mandatory swarm or delegated implementation is requested. No inference, login, account creation, school mutation or paid service is authorized by this plan alone.

**Spec:** PRD P-03/06/08/09A; SDD §§5–6; review F-04/10/12/13/14. Files below are proposed evidence notes under `docs/implementation/evidence/`, with personal account data kept privately. M0 is not the first meaningful product milestone; M1 remains that proof.

## M0-01 — Runtime provider/account readiness

**Prerequisites:** Read-only installed CLI metadata; no product code dependency. **Output:** A short provider onboarding checklist consumed by M1-02 and UI M1-06; no copying of global auth/config.

- [ ] Identify permitted provider account connection method for the private runtime data profile: isolated supported auth login or OS-protected key injection. Record whether a connection/Console workspace is needed and which owner action remains unauthorised.
- [ ] Record billing exposure and current dataHandling terms with authoritative source/date/account-tier; never log tokens or payment details. Existing subscription does not prove zero-charge inference. Unknown billing exposure is exposed for gating.
- [ ] Recommend, for the owner's decision, a dedicated runtime provider account with **no payment method, credit balance or auto-reload** (NO_CHARGE_CAPABILITY). This is the simplest way to satisfy the CONTRACTS first-observation rule, because a misrouted paid call then fails instead of billing. Record how that state was evidenced (provider billing page/date). The alternative is catalog closure proven in M1-02; neither is assumed.
- [ ] Owner answered F-14: block real coursework until retention/training terms are verified. Keep region and school/provider restrictions in broker checks too. A public synthetic packet needs its own explicit test grant; sanitization alone does not erase confidential provenance.
- [ ] Exit with actual connected/needs-owner-connection/terms-unknown status and a next safe step. Do not connect or accept changed terms merely to complete this track.

**Failure/recovery / escalation:** Missing eligible provider does not stop M1 deterministic code/tests; live M1-07 stays blocked. New credential/terms authorization belongs to the owner. No spending.

**Done when:** `M0-provider-readiness.md` records command/version, no-inference result, auth method, billing/data-term evidence or unknowns, required owner action and M1-02 linkage; no credential values. Proposed verification: rerun authorized private `/api/provider` metadata only; expected connected identity or honest zero/unavailable. M1-02 adds executable eligibility tests later.

## M0-02 — Google Cloud and OAuth readiness

**Prerequisites:** None beyond owner-supplied project/account information; no request for broader scope without authorization. **Output:** Read-only readiness checklist for M3-01; private project identifiers stay out of public evidence.

- [ ] Determine whether an owner-authorized Cloud project/OAuth client already exists, required read scopes, consent audience/publishing status, allowed test users and school admin constraints. If absent, give exact setup steps for the owner; do not create project/accounts/consent grants yourself.
- [ ] Account for external Testing refresh-token seven-day expiry except basic-identity-only scopes; Classroom/Drive work needs more than those exceptions. Record actual OAuth status, invalid_grant recovery and visible reauthorization requirement, not guaranteed weekly access.
- [ ] Establish whether comments require a separately permitted dedicated browser read route; API-only comments coverage is blocked. Capture source capability gaps without requiring submission scopes.

**Failure/recovery / escalation:** Admin block/consent restriction leaves imported source flow available; obtain new permissions only from actual owner. No dependency on M1 or M4 UI.

**Done when:** `M0-google-readiness.md` lists project/client availability, scoped read plan, Testing/admin/expiry constraints, account identity verification procedure and blocked surfaces. Expected observable is an actionable permission/setup checklist, not a functioning connection claim. M3-01 owns actual authorized read and `reauth-required-preserves-coverage` test.

## M0-03 — Early supported-browser mechanism decision

**Prerequisites:** No M2/M4 or installed UI dependency. **Output:** Evidence consumed by M5-01; no application worker implementation. Investigate for one focused session, at most two hours, then record result/unknowns instead of broad research.

Predeclared candidates to check against current first-party docs and app-usable permissions:

1. A documented ChatGPT Work/Codex/browser integration that explicitly permits this local application's invocation, full relevant-document transfer and durable result return.
2. A documented first-party connector/tool connection or supported extension/companion protocol exposed to a third-party local app for that workflow, with permitted unattended use.
3. A supported user-mediated file handoff as a fallback candidate only. It does not satisfy autonomous web-chat delegation and must never be scored as WEB-01 unattended success.

- [ ] For each, record documentation URL/date, app availability (not merely this coding harness), terms/authorization, invocation, file transfer/result interface and account/entitlement. Absence of a documented supported route means unavailable/unverified, not a license to use Playwright/DOM/network scraping.
- [ ] Exit AVAILABLE only if every required mechanism/permission has evidence; otherwise list unsupported/unknown and the precise missing interface. No live model dispatch is required for a planning probe; M5-02 owns actual authorized roundtrip.
- [ ] If no candidate qualifies, raise the F-13 owner decision: retain blocked browser target and continue independent OpenCode work, or explicitly authorize an OpenCode-first release scope change. Until answered/approved, retain the locked preference and full-release blocker. Do not silently relabel fallback as the browser workforce.

**Failure/recovery / escalation:** Provider denial stops that mechanism. Continue M1 and unrelated tracks; no paid API substitute or new product requirement.

**Done when:** `M0-browser-mechanisms.md` has candidate-by-candidate evidence, bounded-probe outcome, supported/unverified distinction and owner decision state. Expected output is concrete capability evidence/decision request, never proof of browser inference. M5-01 later tests `developer-only-tool-rejected` and `unsupported-route-reported`.

## M0-04 — Same-project controlled Classroom test readiness

**Prerequisites:** Owner/instructor approval to create/use a test course, same-project coursework and test student; absent authority means checklist only. **Output:** Safe destination prerequisites for M6-02; mock work proceeds regardless.

- [ ] Identify permitted instructor-owned test course and separate test student. Coursework must be created by the same Developer Console project used for attachment/turn-in proof; ordinary teacher-created coursework is not assumed associated.
- [ ] Specify required OAuth scopes/roles and association verification. Separate course/work creation and test mutations from read-only discovery authority. No real student's coursework or production school destination may be used to “test” submission.
- [ ] Specify nonconverted binary Drive upload, local SHA-256 plus MD5, native file ID/history/TURNED_IN receipt checks and cleanup authority. If test environment unavailable, keep local synthetic adapter as mock protocol proof and report missing live evidence.

**Failure/recovery / escalation:** A course/account cannot be created without owner authorization. Missing environment does not block M6 backend/mock work and never counts as live success.

**Done when:** `M0-test-destination-readiness.md` records authorized/not-authorized status, same-project/role requirements, no-production-work rule, exact receipt checklist and remaining setup. M6-02 owns real test execution and `same-project-test-receipt` test; no school mutations occur in this track without separate authorization.

## Handoff

Each track records last verified result, unknowns and next action. Completion is prerequisite clarity, not an application milestone or blanket permission grant. F-13 remains an explicit owner decision if unsupported; F-14 has the owner's fail-closed answer. Preserve all previously verified product work and proceed through actual task prerequisites.
