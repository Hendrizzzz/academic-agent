// The ONLY place a prompt can be formed. A closed set of three requests (create a session on the
// route's model, send one text prompt, interrupt) and a runner that re-checks the route gate
// before the session and before the prompt, audits every message, and aborts on any paid cost,
// foreign model or tool call. The transport is injected so the production gate wiring lives in
// server.ts (which owns the authenticated loopback) and the protocol logic is testable without
// inference. Shapes follow the pinned v2.1.4 OpenAPI (session create, prompt {text}, messages).

export type InferencePost =
  | { kind: 'CREATE_SESSION'; model: { providerID: string; id: string } }
  | { kind: 'PROMPT'; sessionID: string; text: string }
  | { kind: 'INTERRUPT_SESSION'; sessionID: string };

const MAX_PROMPT_BYTES = 1_000_000;

function refuse(): never {
  throw new Error('UNSAFE_PROTOCOL_OPERATION');
}
function exact(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}
const identifier = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);

export function buildInferencePost(operation: InferencePost): { path: string; body?: string } {
  if (!operation || typeof operation !== 'object' || Array.isArray(operation)) refuse();
  const value = operation as Record<string, unknown>;
  if (value.kind === 'CREATE_SESSION') {
    const model = value.model as Record<string, unknown> | undefined;
    if (
      !exact(value, ['kind', 'model']) ||
      !model ||
      typeof model !== 'object' ||
      !exact(model, ['providerID', 'id']) ||
      typeof model.providerID !== 'string' ||
      !/^[A-Za-z0-9_.-]{1,96}$/.test(model.providerID) ||
      typeof model.id !== 'string' ||
      !/^[A-Za-z0-9_.:/-]{1,256}$/.test(model.id)
    )
      refuse();
    return {
      path: '/api/session',
      body: JSON.stringify({ title: 'Academic Agent section', agent: 'academic', model: { providerID: model.providerID, id: model.id } }),
    };
  }
  if (value.kind === 'PROMPT') {
    if (
      !exact(value, ['kind', 'sessionID', 'text']) ||
      !identifier(value.sessionID) ||
      typeof value.text !== 'string' ||
      value.text.length < 1 ||
      Buffer.byteLength(value.text) > MAX_PROMPT_BYTES
    )
      refuse();
    // Text only: no files, agents, skills, commands or metadata can ride along.
    return { path: `/api/session/${value.sessionID}/prompt`, body: JSON.stringify({ text: value.text }) };
  }
  if (value.kind === 'INTERRUPT_SESSION') {
    if (!exact(value, ['kind', 'sessionID']) || !identifier(value.sessionID)) refuse();
    return { path: `/api/session/${value.sessionID}/interrupt` };
  }
  return refuse();
}

export function messagesPath(sessionID: string): string {
  if (!identifier(sessionID)) refuse();
  return `/api/session/${sessionID}/message?order=asc&limit=200`;
}

export interface InferenceTransport {
  post(path: string, body: string | undefined, signal: AbortSignal): Promise<{ status: number; json: unknown }>;
  get(path: string, signal: AbortSignal): Promise<{ status: number; json: unknown }>;
}

export interface AuditedMessage {
  readonly id: string;
  readonly type: string;
  readonly model?: { providerID: string; id: string };
  readonly cost?: number;
  readonly tokens?: { input: number; output: number; reasoning: number };
  readonly finish?: string;
  readonly outcome?: string;
}

export interface PromptResult {
  readonly text: string;
  readonly sessionId: string;
  readonly audit: readonly AuditedMessage[];
}

export class InferenceError extends Error {
  code?: string;
  retryAfterMs?: number;
  status?: number;
}

function fail(message: string, extra: Partial<InferenceError> = {}): never {
  throw Object.assign(new InferenceError(message), extra);
}

function unwrapData(value: unknown): unknown {
  return value && typeof value === 'object' && Object.hasOwn(value, 'data') ? (value as { data: unknown }).data : value;
}

export async function runPrompt(
  transport: InferenceTransport,
  input: {
    model: { providerID: string; id: string };
    text: string;
    pollMs: number;
    deadlineMs: number;
    signal: AbortSignal;
    // Re-evaluates the route/packet/account gates; throws to stop. Called before each request that
    // could start or continue inference.
    gate: () => void;
  },
): Promise<PromptResult> {
  const deadline = AbortSignal.timeout(input.deadlineMs);
  const signal = AbortSignal.any([input.signal, deadline]);
  input.gate();
  const create = buildInferencePost({ kind: 'CREATE_SESSION', model: input.model });
  const created = await transport.post(create.path, create.body, signal);
  const session = unwrapData(created.json) as { id?: unknown } | null;
  if (created.status < 200 || created.status >= 300 || !session || !identifier(session.id)) fail('SESSION_NOT_CREATED');
  const sessionId = session.id as string;
  const interrupt = async () => {
    const request = buildInferencePost({ kind: 'INTERRUPT_SESSION', sessionID: sessionId });
    await transport.post(request.path, request.body, AbortSignal.timeout(10_000)).catch(() => undefined);
  };
  try {
    input.gate();
    const prompt = buildInferencePost({ kind: 'PROMPT', sessionID: sessionId, text: input.text });
    const sent = await transport.post(prompt.path, prompt.body, signal);
    if (sent.status < 200 || sent.status >= 300) fail('PROMPT_REFUSED', { status: sent.status });
    const audit = new Map<string, AuditedMessage>();
    let finalText = '';
    for (;;) {
      if (input.signal.aborted) fail('ABORTED');
      if (deadline.aborted) fail('WORKER_TIMEOUT');
      const listed = await transport.get(messagesPath(sessionId), signal);
      const page = unwrapData(listed.json);
      if (listed.status !== 200 || !Array.isArray(page)) fail('MESSAGES_UNAVAILABLE');
      let outcome: { outcome: string; error?: { type?: string; message?: string; status?: number; retryAfterMs?: number } } | undefined;
      for (const raw of page as Record<string, unknown>[]) {
        const id = typeof raw.id === 'string' ? raw.id : '';
        if (raw.type === 'assistant') {
          const modelRef = raw.model as { providerID: string; id: string } | undefined;
          const tokens = raw.tokens as { input: number; output: number; reasoning: number } | undefined;
          audit.set(id, {
            id,
            type: 'assistant',
            ...(modelRef ? { model: { providerID: modelRef.providerID, id: modelRef.id } } : {}),
            ...(typeof raw.cost === 'number' ? { cost: raw.cost } : {}),
            ...(tokens ? { tokens: { input: tokens.input, output: tokens.output, reasoning: tokens.reasoning } } : {}),
            ...(typeof raw.finish === 'string' ? { finish: raw.finish } : {}),
          });
          // Tripwires evaluated on every observation, before any text is trusted.
          if (!modelRef || modelRef.providerID !== input.model.providerID || modelRef.id !== input.model.id) {
            await interrupt();
            fail('MODEL_MISMATCH');
          }
          if (typeof raw.cost === 'number' && raw.cost > 0) {
            await interrupt();
            fail('PAID_COST_OBSERVED');
          }
          const content = Array.isArray(raw.content) ? (raw.content as Record<string, unknown>[]) : [];
          if (content.some((part) => part.type === 'tool')) {
            await interrupt();
            fail('TOOL_CALL_OBSERVED');
          }
          finalText = content
            .filter((part) => part.type === 'text' && typeof part.text === 'string')
            .map((part) => part.text as string)
            .join('');
        } else if (raw.type === 'idle') {
          audit.set(id, { id, type: 'idle', outcome: String(raw.outcome) });
          outcome = { outcome: String(raw.outcome), ...(raw.error ? { error: raw.error as never } : {}) };
        } else if (id && !audit.has(id)) audit.set(id, { id, type: String(raw.type) });
      }
      if (outcome) {
        if (outcome.outcome === 'succeeded') {
          if (!finalText) fail('EMPTY_OUTPUT');
          return { text: finalText, sessionId, audit: [...audit.values()] };
        }
        if (outcome.outcome === 'interrupted') fail('ABORTED');
        fail('WORKER_ERROR', {
          ...(outcome.error?.type ? { code: outcome.error.type } : {}),
          ...(outcome.error?.retryAfterMs !== undefined ? { retryAfterMs: outcome.error.retryAfterMs } : {}),
          ...(outcome.error?.status !== undefined ? { status: outcome.error.status } : {}),
        });
      }
      await new Promise((resolve) => setTimeout(resolve, input.pollMs));
    }
  } catch (error) {
    if (!(error instanceof InferenceError) || ['WORKER_TIMEOUT', 'ABORTED'].includes(error.message)) await interrupt();
    if (error instanceof InferenceError) throw error;
    // Network/abort surfaced as a plain error: classify by which signal fired.
    if (input.signal.aborted) fail('ABORTED');
    if (deadline.aborted) fail('WORKER_TIMEOUT');
    throw error;
  }
}
