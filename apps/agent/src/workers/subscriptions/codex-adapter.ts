import { createHash } from 'node:crypto';
import type { Provider, Readiness } from '../shared/providers.ts';
import type { EligibleRoute } from '../shared/routes.ts';
import { evaluateCodexStatus, type CodexBlockReason, type CodexConfirmations, type CodexEvidence, type CodexStatusSnapshot } from './codex-evidence.ts';
import { codexExecArguments } from './codex-exec.ts';

// ChatGPT-plan Codex adapter. It reports INCLUDED only while fresh status shows
// a zero-credit personal plan, rechecks that status immediately before and after
// every call, and stays bound to the account, plan, executable and model it first
// verified. Data terms for coursework are not verified, so termsKnown is false and
// chooseProvider admits only SYNTHETIC_PUBLIC material.

export interface CodexAdapterOptions {
  readonly id?: string;
  readonly model: string;
  // Conservative prompt budget in UTF-8 bytes chosen by the engine. Codex does not report model context.
  readonly contextBytes: number;
  readonly confirmations: () => CodexConfirmations;
  readonly readStatus: () => Promise<CodexStatusSnapshot>;
  readonly execute: (text: string, signal: AbortSignal) => Promise<string>;
  readonly now?: () => number;
  readonly ttlMs?: number;
}

export interface SubscriptionAuditEntry {
  readonly at: string;
  readonly phase: 'refresh' | 'before' | 'after';
  readonly outcome: 'INCLUDED_ONLY' | CodexBlockReason;
}

export type RouteFacts = Pick<EligibleRoute,
  'providerId' | 'modelId' | 'accountId' | 'executableHash' | 'configDigest' | 'catalogDigest' |
  'evidenceDigest' | 'checkedAt' | 'expiresAt'>;

export interface SubscriptionProvider extends Provider {
  refresh(): Promise<CodexEvidence>;
  evidence(): CodexEvidence | undefined;
  routeFacts(): RouteFacts | undefined;
  audit(): readonly SubscriptionAuditEntry[];
}

type Included = Extract<CodexEvidence, { status: 'INCLUDED_ONLY' }>;
const BINDING = ['accountDigest', 'plan', 'version', 'executableHash', 'model'] as const;

export function createCodexSubscriptionProvider(options: CodexAdapterOptions): SubscriptionProvider {
  const id = options.id ?? 'codex';
  const now = options.now ?? Date.now;
  const ttlMs = options.ttlMs ?? 5 * 60 * 1000;
  if (!Number.isSafeInteger(options.contextBytes) || options.contextBytes <= 0) throw new Error('CONTEXT_INVALID');
  const configDigest = createHash('sha256').update(JSON.stringify(codexExecArguments(options.model, '<private>'))).digest('hex');
  let latest: CodexEvidence | undefined;
  let bound: Included | undefined;
  let revoked = false;
  let queue: Promise<unknown> = Promise.resolve();
  const log: SubscriptionAuditEntry[] = [];

  async function check(phase: SubscriptionAuditEntry['phase']): Promise<CodexEvidence> {
    let evidence: CodexEvidence;
    try {
      evidence = evaluateCodexStatus(await options.readStatus(), {
        model: options.model, now: now(), ttlMs, confirmations: options.confirmations(),
      });
    } catch {
      evidence = { status: 'BLOCKED', reason: 'STATUS_MALFORMED', checkedAt: new Date(now()).toISOString() };
    }
    if (evidence.status === 'INCLUDED_ONLY' && bound) {
      const current: Included = evidence;
      if (BINDING.some(key => current[key] !== bound![key]))
        evidence = { status: 'BLOCKED', reason: 'BINDING_CHANGED', checkedAt: current.checkedAt };
    }
    latest = evidence;
    log.push(Object.freeze({ at: evidence.checkedAt, phase,
      outcome: evidence.status === 'INCLUDED_ONLY' ? 'INCLUDED_ONLY' : evidence.reason }));
    return evidence;
  }

  const fresh = (): Included | undefined =>
    !revoked && latest?.status === 'INCLUDED_ONLY' && Date.parse(latest.expiresAt) > now() ? latest : undefined;

  async function call(text: string, signal: AbortSignal): Promise<string> {
    signal.throwIfAborted();
    if (Buffer.byteLength(text) > options.contextBytes) throw new Error('CONTEXT_TOO_SMALL');
    if (!bound || revoked) throw new Error('NOT_INCLUDED_ONLY:NO_EVIDENCE');
    const before = await check('before');
    if (before.status !== 'INCLUDED_ONLY')
      throw new Error(before.reason === 'BINDING_CHANGED' ? 'BINDING_CHANGED' : 'NOT_INCLUDED_ONLY:' + before.reason);
    signal.throwIfAborted();
    const output = await options.execute(text, signal);
    const after = await check('after');
    if (after.status === 'INCLUDED_ONLY') return output;
    // A failed post-check can conceal simultaneous account or billing changes.
    revoked = true;
    throw new Error(after.reason === 'BINDING_CHANGED' ? 'BINDING_CHANGED' : 'POST_CHECK_FAILED:' + after.reason);
  }

  return {
    id,
    inspect(): Readiness {
      const evidence = fresh();
      return {
        connected: evidence !== undefined, cost: evidence ? 'INCLUDED' : 'UNKNOWN',
        termsKnown: false, roles: ['write', 'check'], context: options.contextBytes,
      };
    },
    async refresh() {
      const evidence = await check('refresh');
      if (evidence.status === 'INCLUDED_ONLY' && !bound) bound = evidence;
      return evidence;
    },
    evidence: () => latest,
    routeFacts() {
      const evidence = fresh();
      if (!evidence) return undefined;
      return {
        providerId: id, modelId: evidence.model, accountId: evidence.accountDigest,
        executableHash: evidence.executableHash, configDigest, catalogDigest: evidence.catalogDigest,
        evidenceDigest: evidence.evidenceDigest, checkedAt: evidence.checkedAt, expiresAt: evidence.expiresAt,
      };
    },
    audit: () => [...log],
    prompt(text, signal) {
      const run = queue.then(() => call(text, signal));
      queue = run.catch(() => undefined);
      return run;
    },
  };
}
