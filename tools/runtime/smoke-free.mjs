// Live free-model smoke entry point. It is intentionally fail-closed and runs NO inference today.
// Implemented and mock-verified: gated prompt path (server.ts promptOnRoute), section worker adapter,
// runner, DOCX/render/verify/publish pipeline. Missing before this can run live:
//   1. the owner-provided NO_CHARGE_CAPABILITY OpenCode Zen account, connected via the onboarding step;
//   2. the trusted LIVE_METADATA fact producer (account/entitlement, billing attestation, data terms,
//      catalog closure) that builds RouteEvidence from observed metadata, never from caller input.
// No sign-in, payment or account action is performed here.
console.error('LIVE_BLOCKED: no connected NO_CHARGE_CAPABILITY account and no live route-evidence producer yet. No inference attempted.');
process.exitCode = 1;
