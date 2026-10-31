// OWNER STEP. Stores the dedicated OpenCode Zen API key for this app only, sealed with Windows DPAPI
// (CurrentUser) under the private profile. The key is read from the terminal without echo (or from piped
// stdin), never from argv, env, a file or chat, and is never printed. Nothing here signs in, pays or calls the
// provider; it records what YOU declare about the account.
//
//   node tools/runtime/connect-provider.mjs --profile-root <abs profile dir> --account-label <label> \
//        --billing-observed-at <ISO date you checked the billing page> --terms-url https://opencode.ai/docs/zen/ \
//        --i-confirm-dedicated-account-no-payment-method-and-terms-accepted
//
// Billing exposure is recorded as NO_CHARGE_CAPABILITY ONLY because you pass the confirmation flag: the account
// is dedicated, has no payment method or credits, and auto-recharge is off. The attestation expires for route
// purposes after 24 hours; rerun this step (or re-attest) before a later run.
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { createPrivateRuntime } from '../../apps/agent/src/workers/opencode/private-server.ts';
import { connectProviderCredential, issueProviderAuthorization } from '../../apps/agent/src/workers/opencode/onboarding.ts';

function argument(name) {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
}
function readSecret() {
  return new Promise((resolveSecret, reject) => {
    if (!process.stdin.isTTY) {
      let data = '';
      process.stdin.setEncoding('utf8');
      process.stdin.on('data', (chunk) => (data += chunk));
      process.stdin.on('end', () => resolveSecret(data.replace(/[\r\n]+$/, '')));
      process.stdin.on('error', reject);
      return;
    }
    process.stderr.write('Paste the API key (input is hidden), then press Enter: ');
    process.stdin.setRawMode(true);
    process.stdin.resume();
    let value = '';
    const onData = (chunk) => {
      for (const character of String(chunk)) {
        if (character === '\r' || character === '\n') {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.off('data', onData);
          process.stderr.write('\n');
          return resolveSecret(value);
        }
        if (character === '\u0003') {
          process.stdin.setRawMode(false);
          return reject(new Error('CANCELLED'));
        }
        if (character === '\b' || character === '\u007f') value = value.slice(0, -1);
        else value += character;
      }
    };
    process.stdin.on('data', onData);
  });
}

const profileRoot = argument('--profile-root');
const accountLabel = argument('--account-label');
const observedAt = argument('--billing-observed-at');
const termsUrl = argument('--terms-url');
if (
  !profileRoot ||
  !accountLabel ||
  !observedAt ||
  !termsUrl ||
  !process.argv.includes('--i-confirm-dedicated-account-no-payment-method-and-terms-accepted')
) {
  console.error('Refused: all arguments and the explicit confirmation flag are required. See the header of this file.');
  process.exit(2);
}
const observed = Date.parse(observedAt);
if (!Number.isFinite(observed) || observed > Date.now()) {
  console.error('Refused: --billing-observed-at must be the (past) date and time you checked the billing page, e.g. 2026-10-31T21:30:00Z.');
  process.exit(2);
}
const runtime = createPrivateRuntime(resolve(profileRoot));
const authorization = issueProviderAuthorization({
  authority: 'OWNER_AUTHORIZED_PROVIDER_ONBOARDING',
  authorizationId: 'owner-' + randomUUID(),
  providerId: 'opencode',
  accountLabel,
  termsAcknowledged: true,
  termsSourceUrl: termsUrl,
  billing: { exposure: 'NO_CHARGE_CAPABILITY', evidenceSource: 'OWNER_ATTESTED_BILLING_PAGE', observedAt: new Date(observedAt).toISOString() },
  expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
});
const bytes = Buffer.from(await readSecret(), 'utf8');
let reference;
try {
  reference = connectProviderCredential(runtime, authorization, bytes);
} catch (error) {
  console.error('Refused: ' + (error instanceof Error ? error.message : 'CONNECT_FAILED') + (/CREDENTIAL_VALUE_INVALID/.test(String(error?.message)) ? ' (the key must be 1-4096 printable ASCII characters with no spaces)' : ''));
  process.exitCode = 1;
} finally {
  bytes.fill(0);
}
if (!reference) process.exit(process.exitCode ?? 1);
console.log(JSON.stringify({ status: 'CONNECTED_UNVERIFIED', ref: reference.ref, accountLabel: reference.accountLabel, billingExposure: reference.billingExposure, note: 'Credential sealed with DPAPI. No provider call was made; free-route and entitlement are verified by the live evidence step.' }));
