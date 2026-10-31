# First live free-model run — owner runbook

Everything below the account steps is built and verified except the real model call itself. Profile root used throughout:
`%LOCALAPPDATA%\AcademicAgent\profile` (use any dedicated absolute folder, but the SAME one for every step).

## 1. Account (you; I never sign in, pay or click for you)
Dedicated OpenCode Zen account, no payment method, no credits, auto-recharge off, one API key created for this app only.
If Zen will not issue a key without a card, stop and tell me; do not add one.
Note the date/time you checked the billing page shows no payment method/credits.

## 2. Store the key (hidden prompt; never paste it into chat, files, env or auth.json)
```
node tools/runtime/connect-provider.mjs --profile-root "%LOCALAPPDATA%\AcademicAgent\profile" ^
  --account-label "<your label>" --billing-observed-at 2026-11-01T08:00:00Z ^
  --terms-url https://opencode.ai/docs/zen/ --i-confirm-dedicated-account-no-payment-method-and-terms-accepted
```
The key is DPAPI-sealed for your Windows user. The billing attestation counts for 24 hours; rerun this step if older.

## 3. Optional plumbing check (no prompt, no account proof)
```
node tools/smoke/free-artifact.ts --profile-root <same> --opencode-exe "C:\Users\<you>\AppData\Roaming\npm\node_modules\@opencode\cli\bin\opencode.exe" --i-authorize-synthetic-public-run --dry-gate
```

## 4. The live run (synthetic public fixture packet only; free model only; gates enforced)
Same command without `--dry-gate`. It starts a private OpenCode server (never the shared service), re-issues route evidence each lap,
prompts one section at a time, aborts on any cost above zero / foreign model / tool call, renders with LibreOffice, verifies and publishes.
Exit 0 = PUBLISHED. A sanitized audit is written to `<profile>\evidence\free-artifact-<ts>.json` (messages, models, cost, tokens; no key).
Open the desktop (`npm run build && npm run build:desktop`, then launch Electron on `dist\desktop\main.js` with ACADEMIC_AGENT_PROFILE_ROOT=<same>) to see it.

## 5. What to send back
The evidence JSON path/content and the console output. If it stops with `LIVE_BLOCKED` the reason names the gate that refused; nothing was sent.
