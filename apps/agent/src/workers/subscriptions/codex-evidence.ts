import { createHash } from 'node:crypto';

// Pure evaluation of a Codex status snapshot (codex --version plus app-server
// account/read, account/rateLimits/read and model/list). Everything unknown or
// unexpected blocks. The result never carries the email, user id or account id.

// Only versions whose app-server status schema and exec flags were checked locally.
export const VERIFIED_CODEX_VERSIONS: readonly string[] = Object.freeze(['0.177.3']);
// Personal plans only. Workspace plans can draw on workspace credits or USD
// usage-based billing that this status read does not fully describe.
export const INCLUDED_PLANS: readonly string[] = Object.freeze(['free', 'go', 'plus', 'pro', 'prolite', 'promax']);

export interface CodexStatusSnapshot {
  readonly version: string;
  readonly executableHash: string;
  readonly account: unknown;
  readonly rateLimits: unknown;
  readonly models: unknown;
}

// Facts only the student can supply, because no supported interface reports them.
export interface CodexConfirmations {
  // Automatic credit purchase is off in ChatGPT Settings > Usage.
  readonly autoReloadOffConfirmedAt?: string;
  // The student runs the app for personal, non-commercial use of their own plan.
  readonly personalUseConfirmedAt?: string;
}

export type CodexBlockReason =
  | 'STATUS_MALFORMED' | 'VERSION_UNVERIFIED' | 'NOT_SIGNED_IN' | 'NOT_CHATGPT_AUTH' | 'PLAN_NOT_VERIFIED'
  | 'ACCOUNT_UNBOUND' | 'ORDINARY_USAGE_UNAVAILABLE' | 'USAGE_LIMIT_REACHED' | 'CREDITS_UNKNOWN'
  | 'CREDITS_AVAILABLE' | 'SPEND_CONTROL_PRESENT' | 'MODEL_UNAVAILABLE' | 'RELOAD_UNCONFIRMED'
  | 'PERMISSION_UNCONFIRMED'
  // Set by the adapter when fresh evidence names a different account, plan, version, executable or model.
  | 'BINDING_CHANGED';

export type CodexEvidence =
  | {
      readonly status: 'INCLUDED_ONLY';
      readonly accountDigest: string;
      readonly plan: string;
      readonly version: string;
      readonly executableHash: string;
      readonly model: string;
      readonly catalogDigest: string;
      readonly evidenceDigest: string;
      readonly checkedAt: string;
      readonly expiresAt: string;
    }
  | { readonly status: 'BLOCKED'; readonly reason: CodexBlockReason; readonly checkedAt: string };

export interface EvaluateOptions {
  readonly model: string;
  readonly now: number;
  readonly ttlMs: number;
  readonly confirmations: CodexConfirmations;
}

class Blocked extends Error {
  readonly reason: CodexBlockReason;
  constructor(reason: CodexBlockReason) { super(reason); this.reason = reason; }
}
const fail = (reason: CodexBlockReason): never => { throw new Blocked(reason); };
const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : fail('STATUS_MALFORMED');
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

function confirmedBefore(value: unknown, now: number): boolean {
  if (typeof value !== 'string') return false;
  const at = Date.parse(value);
  return Number.isFinite(at) && at <= now;
}

function checkBucket(value: unknown, plan: string) {
  const bucket = record(value);
  if (bucket.planType !== plan) fail('PLAN_NOT_VERIFIED');
  if (bucket.rateLimitReachedType !== null || bucket.spendControlReached === true) fail('USAGE_LIMIT_REACHED');
  if (bucket.primary === null && bucket.secondary === null) fail('STATUS_MALFORMED');
  for (const window of [bucket.primary, bucket.secondary]) {
    if (window === null) continue;
    const used = record(window).usedPercent;
    if (typeof used !== 'number' || !Number.isFinite(used) || used < 0) fail('STATUS_MALFORMED');
    if ((used as number) >= 100) fail('USAGE_LIMIT_REACHED');
  }
  if (bucket.credits === null || bucket.credits === undefined) fail('CREDITS_UNKNOWN');
  const credits = record(bucket.credits);
  const { hasCredits, unlimited, balance } = credits;
  if (typeof hasCredits !== 'boolean' || typeof unlimited !== 'boolean') fail('CREDITS_UNKNOWN');
  if (balance !== null && (typeof balance !== 'string' || !/^\d+(\.\d+)?$/.test(balance))) fail('CREDITS_UNKNOWN');
  if (hasCredits || unlimited || (typeof balance === 'string' && Number(balance) !== 0)) fail('CREDITS_AVAILABLE');
  if (bucket.individualLimit !== null) fail('SPEND_CONTROL_PRESENT');
}

export function evaluateCodexStatus(snapshot: CodexStatusSnapshot, options: EvaluateOptions): CodexEvidence {
  const checkedAt = new Date(options.now).toISOString();
  try {
    const version = /^codex-cli (\d+\.\d+\.\d+)$/.exec(String(snapshot.version).trim())?.[1];
    if (!version || !VERIFIED_CODEX_VERSIONS.includes(version)) fail('VERSION_UNVERIFIED');
    if (!/^[0-9a-f]{64}$/.test(snapshot.executableHash)) fail('STATUS_MALFORMED');

    const response = record(snapshot.account);
    if (response.account === null) fail('NOT_SIGNED_IN');
    const account = record(response.account);
    if (account.type !== 'chatgpt') fail('NOT_CHATGPT_AUTH');
    const plan = account.planType;
    if (typeof plan !== 'string' || !INCLUDED_PLANS.includes(plan)) fail('PLAN_NOT_VERIFIED');

    const limits = record(snapshot.rateLimits);
    if (typeof limits.accountId !== 'string' || limits.accountId.length === 0) fail('ACCOUNT_UNBOUND');
    if (limits.ordinaryUsageAllowed !== true) fail('ORDINARY_USAGE_UNAVAILABLE');
    const buckets = [limits.rateLimits];
    if (limits.rateLimitsByLimitId !== null) buckets.push(...Object.values(record(limits.rateLimitsByLimitId)));
    for (const bucket of buckets) checkBucket(bucket, plan as string);

    const models = record(snapshot.models).data;
    if (!Array.isArray(models)) fail('STATUS_MALFORMED');
    const ids = (models as unknown[]).map(m => record(m).id).filter((id): id is string => typeof id === 'string').sort();
    if (!ids.includes(options.model)) fail('MODEL_UNAVAILABLE');

    if (!confirmedBefore(options.confirmations.personalUseConfirmedAt, options.now)) fail('PERMISSION_UNCONFIRMED');
    if (!confirmedBefore(options.confirmations.autoReloadOffConfirmedAt, options.now)) fail('RELOAD_UNCONFIRMED');

    const accountDigest = sha256('codex-account\0' + (limits.accountId as string));
    const catalogDigest = sha256(JSON.stringify(ids));
    const base = {
      accountDigest, plan: plan as string, version: version as string, executableHash: snapshot.executableHash,
      model: options.model, catalogDigest,
    };
    return {
      status: 'INCLUDED_ONLY', ...base, evidenceDigest: sha256(JSON.stringify([base, checkedAt])),
      checkedAt, expiresAt: new Date(options.now + options.ttlMs).toISOString(),
    };
  } catch (error) {
    return { status: 'BLOCKED', reason: error instanceof Blocked ? error.reason : 'STATUS_MALFORMED', checkedAt };
  }
}
