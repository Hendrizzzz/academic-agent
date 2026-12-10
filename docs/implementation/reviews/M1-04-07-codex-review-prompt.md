# Ready-to-paste different-family review prompt (M1-04 to M1-07, deterministic scope)

Use after (or together with) `M1-02-03-codex-review-prompt.md`. Everything here is deterministic/mock-worker evidence with a real
LibreOffice render and a real Electron/engine process; no live model ran, so M1 as a whole is NOT complete.

```text
You are the independent different-family technical reviewer for Academic Agent.
Repository: https://github.com/Hendrizzzz/academic-agent  Branch: main
Review range: ee88ff3..16f716d (later commits changed only documents, including owner-approved specification changes)
Released plan: 99b47e95621f98d9e3ce52b066585701441babd7. Frozen files must be untouched within that range
(`node tools/governance/spec-freeze.mjs check`).

Scope (deterministic only; the model worker and reviewer in these tests are mocks over a committed synthetic fixture):
M1-04 DOCX generation/render validation: apps/agent/src/artifacts/{docx,render,validate}.ts, tests/integration/docx-roundtrip.test.ts.
M1-05 verification and publication: artifacts/{verify,publish}.ts, store migration 004, store/{attempts,publication}.ts,
  tests/unit/rubric-report.test.ts, tests/integration/publication.test.ts.
M1-06 desktop: transport/queries.ts, artifacts/previews.ts, apps/desktop/**, migration 005, tests/integration/{engine-ipc,desktop-queries,store-views}.test.ts,
  tests/e2e/first-artifact.test.ts.
M1-07 deterministic cases: artifacts/pipeline.ts, store.park, render slots, tests/integration/restart.test.ts.
Run (node v24.19.0, LibreOffice installed): npm run typecheck; node --test tests/unit/*.test.ts tests/integration/*.test.ts; npm run test:e2e -- tests/e2e/first-artifact.test.ts

Specific scrutiny requested:
1. Readiness: can any path yield PREPARED_PRIVATE without every mandatory item PASS? (verifyArtifact; the issued-report registry via
   Symbol.for in verify.ts/publication.ts; frozen-criteria digest; located-evidence rule; render absent => UNKNOWN; visual always UNKNOWN.)
2. Publication CAS: attempt/revision/ownership/lineage/hash conflicts, the journal -> rename -> commit ordering, DB-failure-after-rename recovery,
   report immutability triggers, and the VERIFYING->PREPARED_PRIVATE|DRAFT_INCOMPLETE transition being atomic with the artifact row.
3. Untrusted DOCX/PDF handling: the bounded ZIP reader, active-content refusal, LibreOffice launch (absolute path only, per-run profile, tree kill,
   machine-wide slots with dead-owner reclaim), pdf.js/canvas use.
4. The renderer boundary: fixed IPC channels, sender-frame check, sandbox/CSP, identifier-only queries, the only file-open path, STALE_COMMAND guards,
   the client verifying the server proof before sending its own, and the e2e harness's handling of Electron inheritable handles.
5. Honesty: BUILD_STATUS and task notes label mock vs real; `model.access` never claims verification; nothing in the desktop implies submission.
6. Known open items to confirm are recorded, not hidden: no real model reviewer, no engine crash-restart supervision, no real split-row render negative.
   (An unexpected error after VERIFYING began releases the attempt to RETRYING under its fence; check store.release and pipeline.ts.)

Return severity-ranked findings with file:line evidence and an explicit verdict per task (READY / REVISION_REQUIRED) for the deterministic scope.
Do not authorize billing, sign-in, weaker acceptance or school writes. State remaining unknowns.
```
