# First live run with OpenCode

This guide runs one real AI model on the public sample assignment. It covers **OpenCode only**; other providers arrive with
[P-01](tasks/P-01-ai-providers.md). Every step except the model call itself has been tested.

The person running the project completes steps 1 and 2 and authorizes step 4. An agent must never sign in, pay or enter the key
for them. Run all commands in PowerShell from the repository root, with the same profile folder each time.

## 1. Create the account

Create an OpenCode Zen account used only for this app, with no payment method, no credit and automatic recharge off. Create one API
key. If a card is required, stop and report it. Note when you checked the billing page.

## 2. Store the key

Set these once per PowerShell window:

```powershell
$agentProfile = "$env:LOCALAPPDATA\AcademicAgent\profile"
```

```powershell
$opencode = "$env:APPDATA\npm\node_modules\@opencode\cli\bin\opencode.exe"
```

Replace the label and the time (UTC) with your own. The key is requested in a hidden prompt; never put it in chat, a file or an
environment variable.

```powershell
node tools/runtime/connect-provider.mjs --profile-root $agentProfile --account-label "<your label>" --billing-observed-at <YYYY-MM-DDTHH:MM:SSZ> --terms-url https://opencode.ai/docs/zen/ --i-confirm-dedicated-account-no-payment-method-and-terms-accepted
```

The key is encrypted for your Windows user and cannot be reused by another person. The billing confirmation lasts 24 hours; repeat
this step if it expires.

## 3. Check the setup (optional)

This sends nothing to a model and proves nothing about the account.

```powershell
node tools/smoke/free-artifact.ts --profile-root $agentProfile --opencode-exe $opencode --i-authorize-synthetic-public-run --dry-gate
```

## 4. Run it

```powershell
node tools/smoke/free-artifact.ts --profile-root $agentProfile --opencode-exe $opencode --i-authorize-synthetic-public-run
```

The run stops if it sees any cost, an unexpected model or a tool call. Exit code 0 means a document was published.

## 5. Record the result

A report without the key is saved as `evidence\free-artifact-<time>.json` in the profile folder. Add a short summary to the
[M1-07 task note](tasks/M1-07.md). If the output says `LIVE_BLOCKED`, its `reason` names the check that stopped the run.

To view the document, build the app with `npm run build` and `npm run build:desktop`, set `ACADEMIC_AGENT_PROFILE_ROOT` to the same
folder, and open `dist\desktop\main.js` with Electron.
