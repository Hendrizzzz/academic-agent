// M1 worker permission handling. The generated runtime policy already denies
// everything except scoped workspace file actions, so a pending permission ask is
// by definition unexpected. The engine never grants one: it rejects every ask within
// a bounded deadline and logs an allowlisted, size-limited record. If rejection
// itself fails or hangs, the caller retires the affected session/server rather than
// leaving a non-interactive worker blocked.

export interface PermissionAsk {
  readonly id: string;
  readonly sessionID: string;
  readonly action: string;
  readonly resources: readonly string[];
}

export type AskReply = (requestID: string, reply: 'reject') => Promise<void>;

export interface AskLogEntry {
  readonly requestID: string;
  readonly sessionID: string;
  readonly action: string;
  readonly resourceCount: number;
  readonly outcome: 'REJECTED' | 'REJECTION_FAILED' | 'REJECTION_TIMEOUT' | 'MALFORMED_ASK';
  readonly elapsedMs: number;
}

export interface AskResponderOptions {
  readonly reply: AskReply;
  // Called when an ask could not be rejected in time: abort/retire the session.
  readonly onFailure: (reason: 'REJECTION_FAILED' | 'REJECTION_TIMEOUT' | 'MALFORMED_ASK') => void;
  readonly log: (entry: AskLogEntry) => void;
  readonly deadlineMs?: number;
}

const idPattern = /^[A-Za-z0-9_-]{1,128}$/;
const DEFAULT_DEADLINE_MS = 5000;
const MAX_DEADLINE_MS = 30000;

function bounded(value: unknown): string {
  return typeof value === 'string' ? value.slice(0, 64).replace(/[^\x20-\x7e]/g, '?') : '?';
}

export class ConfinedAskResponder {
  private readonly options: AskResponderOptions;
  private readonly deadlineMs: number;

  constructor(options: AskResponderOptions) {
    const deadline = options.deadlineMs ?? DEFAULT_DEADLINE_MS;
    if (!Number.isSafeInteger(deadline) || deadline <= 0 || deadline > MAX_DEADLINE_MS)
      throw new Error('INVALID_ASK_DEADLINE');
    this.options = options;
    this.deadlineMs = deadline;
  }

  async handle(ask: unknown): Promise<AskLogEntry['outcome']> {
    const started = Date.now();
    const value = ask as Partial<PermissionAsk> | null;
    const wellFormed =
      !!value &&
      typeof value === 'object' &&
      typeof value.id === 'string' &&
      idPattern.test(value.id) &&
      typeof value.sessionID === 'string' &&
      idPattern.test(value.sessionID) &&
      typeof value.action === 'string' &&
      Array.isArray(value.resources);
    const entry = (outcome: AskLogEntry['outcome']): AskLogEntry => ({
      requestID: bounded(value?.id),
      sessionID: bounded(value?.sessionID),
      action: bounded(value?.action),
      resourceCount: Array.isArray(value?.resources) ? value.resources.length : 0,
      outcome,
      elapsedMs: Date.now() - started,
    });
    if (!wellFormed) {
      // Without a valid request ID there is nothing to reject: fail the session.
      this.options.log(entry('MALFORMED_ASK'));
      this.options.onFailure('MALFORMED_ASK');
      return 'MALFORMED_ASK';
    }
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.options.reply(value.id as string, 'reject'),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('REJECTION_TIMEOUT')), this.deadlineMs);
        }),
      ]);
      this.options.log(entry('REJECTED'));
      return 'REJECTED';
    } catch (error) {
      const outcome = (error as Error).message === 'REJECTION_TIMEOUT' ? 'REJECTION_TIMEOUT' : 'REJECTION_FAILED';
      this.options.log(entry(outcome));
      this.options.onFailure(outcome);
      return outcome;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
