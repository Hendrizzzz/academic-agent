# M1-02 — Disabled model selection is not a preventive boundary

Status: OPEN, live execution on EXPOSED/UNKNOWN billing blocked. Deterministic
M1-02/M1-03 implementation may continue. Not a request for paid inference.

Branch: codex/implementation. Released plan:
`99b47e95621f98d9e3ce52b066585701441babd7`. Starting verified checkpoint:
`2f281e17f7c7ceab62d266fd6db319fe35ed62fa`; M1-02 pre-code note `3aeef2e`.
Verified foundation: `556bde2e16912904b9e3ef7b09bed256aeafeabd` (27 unit / 59
integration, build/typecheck/spec-freeze/diff check pass). Changes are M1-02
runtime/route/DPAPI code, its tests and metadata probes;
no frozen specifications changed. No preexisting work is discarded.

## Reproduction and observed result

Windows, Node v24.19.0; actual OpenCode v2.1.4, executable SHA-256
`b12b0613e9b4a491e5b12d90a5e9bbae6d261fe9688c82bf73125a036963d399`.

`rtk proxy node tools/runtime/probe-route-boundary.mjs <absolute-opencode.exe>`
creates a scratch current-user-private runtime, isolates every config/data/state/
cache/DB path, removes inherited provider/integration keys and uses api --standalone
only. The root is removed afterward. No prompt/generate/compact/shell/login or
actual model request occurs. The target is explicitly synthetic model metadata,
not evidence of a real provider price or paid entitlement.

The probe generates all classified configuration keys, denies unused providers/
tools/integrations, disables warming/sharing/updates, pins the root and named
agents to an observed free model, and adds a disabled synthetic cost-bearing
sibling under the same provider. It verifies the source paths and normalized
configuration read-back before selection probes.

Expected (CONTRACTS catalog closure): disabled model is not usable, default is
free, and session.create/session.switchModel reject the disabled selection.
Actual:

- Configuration-source verification passes. Installed encoding normalizes model
  strings to objects and elides empty mcp.servers/experimental.policies; narrowly
  equivalent normalization is regression-tested, changed values still fail.
- /api/model usable entries are all-tier FREE; synthetic disabled entry absent.
- /api/model/default resolves to opencode/deepseek-v4.1-flash-free.
- session.create for academic-synthetic-paid-probe: **accepted**, returned session
  retains that model ID, cost 0, with no inference.
- session.switchModel from a valid free session to that disabled ID: **accepted**.
- closureVerified remains **false**. Successful metadata calls are not proof of
  a safe provider request or of model/tool execution behavior.

Schema digest in this run:
`aa3cb47ef02efff3ef2ef6b1452ad63823a715eb4912ac46987254564b4c4219`.
Configuration digest:
`01490f6e7bec6d68977d4473c1bc799306ff754e39ac859ee1e31929370a1ed1`.
Source digest (scratch paths are part of it, so a new scratch run differs):
`e9dd8ad69b6b712f516adf5a30c3c7fe0c8be15cbbd8243bc3bfc8500cbeaf47`.
Scratch session IDs/costs are not coursework, billing or artifact proof.

## Safety disposition and next work

Do not perform a first inference to discover whether the model would later be
rejected. Catalog filtering does not establish request prevention. Existing gate
tests reject EXPOSED/UNKNOWN first runs without verified closure; UNKNOWN remains
exposed. Provider connection/entitlement, full routing/audit and tool boundaries
are still required. The isolated initial metadata profile has zero connected
providers; catalog presence does not create account authorization.

Options supported by the released contract:

1. Explicitly authorized, independently verified NO_CHARGE_CAPABILITY runtime
   account/credential, with account/data terms and all other gates satisfied.
   This is the existing first-observation exception, not new paid authority.
2. A supported installed integration/version that enforces complete model closure
   before requests. Revalidate executable, schema, policy and all routes; no
   downgrade, global configuration mutation or replacement is assumed authorized.

Recommend preserving the block while implementing the remaining deterministic
boundaries and reviewable isolated onboarding. Do not invent connected proof,
copy global auth or ask for an account action before the concrete path exists.
Independent different-family diagnosis/review remains pending.

## BLOCKER_PROTOCOL review prompt

Review Academic Agent M1-02 on codex/implementation under released plan
99b47e95621f98d9e3ce52b066585701441babd7. Inspect this blocker, task M1-02,
CONTRACTS catalog closure/first-observation, private-server/configuration/gate code
and probe-route-boundary.mjs at the recorded feature checkpoint. Diagnose whether
accepted disabled model IDs invalidate preventive closure (no inference was run),
identify a supported minimal correction or confirm the NO_CHARGE_CAPABILITY path,
and state remaining account/routing/policy evidence. Return severity, evidence,
options and verification. Do not authorize billing, sign-in, weaker criteria or
new school actions. Continue deterministic work; live proof stays blocked.
