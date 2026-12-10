import { join } from 'node:path';
import { findOnPath, runCommand, workerEnvironment } from './command.ts';
import type { CommandResult } from './command.ts';
import { ProviderError } from './types.ts';
import type { ConnectionState, CostKind, CustomProvider, CustomTerms, DataTerms, ProviderStatus } from './types.ts';

// One adapter per provider the student can turn on. An adapter only knows how to detect its tool and
// send text; whether it may run is decided by the route gate from the student's settings.

export interface SendResult {
  text: string;
  usage?: { inputTokens: number; outputTokens: number };
}

export interface LastCheck {
  result: 'CONNECTED' | 'NOT_SIGNED_IN' | 'LIMIT_REACHED' | 'FAILED';
  version: string | null;
  detail: string | null;
  checkedAt: string;
}

export interface ProviderAdapter {
  readonly id: string;
  readonly label: string;
  readonly kind: 'command' | 'http' | 'opencode';
  // Re-detects the tool (version, reachability) and returns the status the gate will use.
  refresh(): Promise<ProviderStatus>;
  // The status from the last refresh, for the synchronous gate.
  current(): ProviderStatus;
  send(text: string, signal: AbortSignal): Promise<SendResult>;
}

export interface AdapterContext {
  // Private empty working directory for tools, inside the profile (never a project or source folder).
  workRoot: string;
  lastCheck: (providerId: string) => LastCheck | undefined;
  readApiKey?: (ref: string) => string | undefined;
  environment?: NodeJS.ProcessEnv;
  fetch?: typeof fetch;
}

// ---------------------------------------------------------------------------------------------
// Ready-made command-line providers. Sources were read on 2026-12-11; see docs/implementation/
// tasks/P-01-ai-providers.md for links and what each one does and does not allow.

const CHECKED = '2026-12-11';

interface CommandSpec {
  id: string;
  label: string;
  program: string;
  args: readonly string[];
  cost: CostKind;
  terms: DataTerms | null;
  contextTokens: number;
  parse: (result: CommandResult) => string;
  signInHint: string;
}

function failure(result: CommandResult): never {
  const text = `${result.stdout}\n${result.stderr}`;
  if (/not logged in|please run \/login|not signed in|sign in|log in|login required|unauthori[sz]ed|authenticat/i.test(text))
    throw new ProviderError('PROVIDER_NOT_SIGNED_IN');
  if (/usage limit|rate limit|session limit|quota|too many requests|resource.?exhausted|\b429\b/i.test(text))
    throw new ProviderError('PROVIDER_LIMIT_REACHED');
  throw new ProviderError('PROVIDER_ERROR');
}

function json(text: string): Record<string, unknown> {
  const start = text.indexOf('{');
  if (start < 0) throw new ProviderError('TOOL_OUTPUT_UNRECOGNIZED');
  try {
    const value = JSON.parse(text.slice(start)) as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new ProviderError('TOOL_OUTPUT_UNRECOGNIZED');
  }
}

export const COMMAND_PRESETS: readonly CommandSpec[] = Object.freeze([
  {
    id: 'gemini',
    label: 'Gemini',
    program: 'gemini',
    // Headless mode; the request itself arrives on standard input.
    args: ['-p', 'Carry out the request given on standard input. Reply with text only.', '--output-format', 'json'],
    cost: 'SUBSCRIPTION',
    terms: {
      retention: 'retained',
      training: 'used',
      summary: 'With a personal Google account, Google may use prompts to improve its products, including training.',
      sourceUrl: 'https://geminicli.com/docs/resources/tos-privacy/',
      checkedAt: CHECKED,
    },
    contextTokens: 1_000_000,
    parse(result) {
      if (result.code !== 0) failure(result);
      const body = json(result.stdout);
      if (body.error) failure(result);
      if (typeof body.response !== 'string') throw new ProviderError('TOOL_OUTPUT_UNRECOGNIZED');
      return body.response;
    },
    signInHint:
      'Open a terminal, run "gemini" once and sign in. Google moved free and Google One accounts to Antigravity CLI in June 2026, so Gemini CLI sign-in may need a paid plan.',
  },
  {
    id: 'claude',
    label: 'Claude',
    program: 'claude',
    // --safe-mode: none of the student's own Claude Code customizations (CLAUDE.md, plugins, hooks,
    // MCP servers) reach the work. --tools "": no tools at all. The prompt arrives on standard input.
    args: ['-p', '--output-format', 'json', '--safe-mode', '--tools', '', '--strict-mcp-config', '--no-session-persistence', '--permission-mode', 'dontAsk'],
    cost: 'SUBSCRIPTION',
    terms: {
      retention: 'retained',
      training: 'opt-in',
      summary: 'On Claude Free, Pro and Max, chats are used for training only if you turn that on in your Claude privacy settings.',
      sourceUrl: 'https://www.anthropic.com/news/updates-to-our-consumer-terms',
      checkedAt: CHECKED,
    },
    contextTokens: 200_000,
    parse(result) {
      let body: Record<string, unknown>;
      try {
        body = json(result.stdout);
      } catch (error) {
        if (result.code !== 0) failure(result);
        throw error;
      }
      if (body.is_error === true || result.code !== 0) failure({ ...result, stdout: String(body.result ?? '') });
      if (typeof body.result !== 'string') throw new ProviderError('TOOL_OUTPUT_UNRECOGNIZED');
      return body.result;
    },
    signInHint: 'Open a terminal, run "claude" once and sign in with your Claude account.',
  },
  {
    id: 'codex',
    label: 'ChatGPT (Codex)',
    program: 'codex',
    // Read-only sandbox; "-" reads the prompt from standard input. The final answer is on stdout.
    args: ['exec', '--sandbox', 'read-only', '--skip-git-repo-check', '--color', 'never', '-'],
    cost: 'SUBSCRIPTION',
    terms: {
      retention: 'retained',
      training: 'used',
      summary: 'On ChatGPT Free, Plus and Pro, chats may be used for training unless you turn off "Improve the model for everyone".',
      sourceUrl: 'https://help.openai.com/en/articles/7730893-data-controls-in-chatgpt',
      checkedAt: CHECKED,
    },
    contextTokens: 200_000,
    parse(result) {
      if (result.code !== 0) failure(result);
      const text = result.stdout.trim();
      if (!text) throw new ProviderError('TOOL_OUTPUT_UNRECOGNIZED');
      return text;
    },
    signInHint: 'Open a terminal, run "codex" once and sign in with your ChatGPT account.',
  },
]);

function termsFrom(custom: CustomTerms | null, summary: string): DataTerms | null {
  if (!custom) return null;
  return { retention: custom.retention, training: custom.training, summary, sourceUrl: custom.sourceUrl, checkedAt: CHECKED };
}

function connectionFrom(check: LastCheck | undefined, version: string | null): { connection: ConnectionState; changed: boolean } {
  if (!check) return { connection: 'NOT_TESTED', changed: false };
  // A tool that updated since its last test may have changed its commands or output: test again.
  if (check.version !== version) return { connection: 'NOT_TESTED', changed: true };
  if (check.result === 'FAILED') return { connection: 'NOT_TESTED', changed: false };
  return { connection: check.result, changed: false };
}

function reasonFor(label: string, connection: ConnectionState, changed: boolean, hint: string): string | null {
  if (changed) return `${label} was updated since it was last tested. Test the connection again in Settings.`;
  if (connection === 'NOT_TESTED') return `Test the connection to ${label} in Settings before it is used.`;
  if (connection === 'NOT_SIGNED_IN') return `${label} is not signed in. ${hint}`;
  if (connection === 'LIMIT_REACHED') return `${label} reached its usage limit. Work continues with your next AI, or waits.`;
  return null;
}

class CommandAdapter implements ProviderAdapter {
  readonly kind = 'command' as const;
  readonly id: string;
  readonly label: string;
  private spec: CommandSpec;
  private context: AdapterContext;
  private executable: string | undefined;
  private fixed: string | undefined;
  private status: ProviderStatus;

  constructor(spec: CommandSpec, context: AdapterContext, fixedExecutable?: string) {
    this.spec = spec;
    this.id = spec.id;
    this.label = spec.label;
    this.context = context;
    this.fixed = fixedExecutable;
    this.status = this.compose(null, false);
  }

  private compose(version: string | null, available: boolean): ProviderStatus {
    const { connection, changed } = available ? connectionFrom(this.context.lastCheck(this.id), version) : { connection: 'UNAVAILABLE' as const, changed: false };
    return {
      providerId: this.id,
      label: this.label,
      kind: 'command',
      available,
      connection,
      version,
      cost: this.spec.cost,
      dataTerms: this.spec.terms,
      contextTokens: this.spec.contextTokens,
      reason: available
        ? reasonFor(this.label, connection, changed, this.spec.signInHint)
        : this.fixed
          ? `The program set for ${this.label} was not found. Check it in Settings.`
          : `${this.label} is not installed on this computer. ${this.spec.signInHint}`,
    };
  }

  async refresh(): Promise<ProviderStatus> {
    const environment = this.context.environment ?? process.env;
    this.executable = this.fixed ?? findOnPath(this.spec.program, environment);
    if (!this.executable) return (this.status = this.compose(null, false));
    try {
      const result = await runCommand({
        executable: this.executable,
        args: ['--version'],
        stdin: '',
        cwd: join(this.context.workRoot, this.id),
        signal: AbortSignal.timeout(20_000),
        timeoutMs: 20_000,
        environment: workerEnvironment(environment),
        maxOutputBytes: 64 * 1024,
      });
      const version = /\d+\.\d+(?:\.\d+)?(?:[-+.][0-9A-Za-z.-]+)?/.exec(result.stdout + result.stderr)?.[0] ?? null;
      this.status = this.compose(version, result.code === 0 && version !== null);
    } catch {
      this.status = this.compose(null, false);
    }
    return this.status;
  }

  current(): ProviderStatus {
    return this.status;
  }

  async send(text: string, signal: AbortSignal): Promise<SendResult> {
    if (!this.executable) throw new ProviderError('PROVIDER_UNAVAILABLE');
    const result = await runCommand({
      executable: this.executable,
      args: this.spec.args,
      stdin: text,
      cwd: join(this.context.workRoot, this.id),
      signal,
      environment: workerEnvironment(this.context.environment ?? process.env),
    });
    return { text: this.spec.parse(result) };
  }
}

export function commandPreset(id: string, context: AdapterContext): ProviderAdapter | undefined {
  const spec = COMMAND_PRESETS.find((preset) => preset.id === id);
  return spec ? new CommandAdapter(spec, context) : undefined;
}

// "Other AI" command-line tool: an executable and fixed arguments the student entered in Settings. The
// prompt is on standard input, the answer is plain text on standard output.
export function customCommand(custom: Extract<CustomProvider, { kind: 'command' }>, context: AdapterContext): ProviderAdapter {
  return new CommandAdapter(
    {
      id: custom.id,
      label: custom.label,
      program: '',
      args: custom.args,
      cost: custom.cost,
      terms: termsFrom(custom.terms, 'Terms as you entered them in Settings.'),
      contextTokens: custom.contextTokens,
      parse(result) {
        if (result.code !== 0) failure(result);
        const text = result.stdout.trim();
        if (!text) throw new ProviderError('TOOL_OUTPUT_UNRECOGNIZED');
        return text;
      },
      signInHint: 'Sign in with the tool itself, then test the connection again.',
    },
    context,
    custom.executable,
  );
}

// ---------------------------------------------------------------------------------------------
// "Other AI" service with an OpenAI-compatible address: hosted services and local model servers.

export function isLoopback(url: URL): boolean {
  return ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
}

class HttpAdapter implements ProviderAdapter {
  readonly kind = 'http' as const;
  readonly id: string;
  readonly label: string;
  private custom: Extract<CustomProvider, { kind: 'http' }>;
  private context: AdapterContext;
  private status: ProviderStatus;
  private base: URL;

  constructor(custom: Extract<CustomProvider, { kind: 'http' }>, context: AdapterContext) {
    this.custom = custom;
    this.id = custom.id;
    this.label = custom.label;
    this.context = context;
    this.base = new URL(custom.baseUrl.replace(/\/+$/, '') + '/');
    this.status = this.compose(false, 'UNAVAILABLE', `${this.label} has not been checked yet.`);
  }

  private terms(): DataTerms | null {
    if (this.custom.terms) return termsFrom(this.custom.terms, 'Terms as you entered them in Settings.');
    // A model server on this computer keeps the work on this computer.
    if (isLoopback(this.base))
      return { retention: 'none', training: 'none', summary: 'Runs on this computer; nothing is sent to an online service.', sourceUrl: this.base.origin, checkedAt: new Date().toISOString().slice(0, 10) };
    return null;
  }

  private compose(available: boolean, connection: ConnectionState, reason: string | null): ProviderStatus {
    return {
      providerId: this.id,
      label: this.label,
      kind: 'http',
      available,
      connection,
      version: this.custom.model,
      cost: this.custom.cost,
      dataTerms: this.terms(),
      contextTokens: this.custom.contextTokens,
      reason,
    };
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    const key = this.custom.apiKeyRef ? this.context.readApiKey?.(this.custom.apiKeyRef) : undefined;
    if (key) headers.authorization = `Bearer ${key}`;
    return headers;
  }

  async refresh(): Promise<ProviderStatus> {
    const call = this.context.fetch ?? fetch;
    try {
      const response = await call(new URL('models', this.base), { headers: this.headers(), redirect: 'error', signal: AbortSignal.timeout(15_000) });
      if (response.status === 401 || response.status === 403)
        return (this.status = this.compose(true, 'NOT_SIGNED_IN', `${this.label} refused the API key. Enter a valid key in Settings.`));
      if (!response.ok) return (this.status = this.compose(false, 'UNAVAILABLE', `${this.label} answered with an error (${response.status}).`));
      const body = (await response.json()) as { data?: { id?: unknown }[] };
      const listed = Array.isArray(body.data) && body.data.some((model) => model?.id === this.custom.model);
      if (!listed) return (this.status = this.compose(false, 'UNAVAILABLE', `${this.label} does not offer the model "${this.custom.model}".`));
      const { connection, changed } = connectionFrom(this.context.lastCheck(this.id), this.custom.model);
      return (this.status = this.compose(true, connection, reasonFor(this.label, connection, changed, 'Check the address and key in Settings.')));
    } catch {
      return (this.status = this.compose(false, 'UNAVAILABLE', `${this.label} could not be reached at ${this.base.origin}.`));
    }
  }

  current(): ProviderStatus {
    return this.status;
  }

  async send(text: string, signal: AbortSignal): Promise<SendResult> {
    const call = this.context.fetch ?? fetch;
    let response: Response;
    try {
      response = await call(new URL('chat/completions', this.base), {
        method: 'POST',
        headers: this.headers(),
        redirect: 'error',
        signal,
        body: JSON.stringify({ model: this.custom.model, messages: [{ role: 'user', content: text }], temperature: 0.2, stream: false }),
      });
    } catch {
      if (signal.aborted) throw new Error('WORKER_CANCELLED');
      throw new ProviderError('PROVIDER_UNAVAILABLE');
    }
    if (response.status === 401 || response.status === 403) throw new ProviderError('PROVIDER_NOT_SIGNED_IN');
    if (response.status === 402 || response.status === 429) throw new ProviderError('PROVIDER_LIMIT_REACHED');
    if (!response.ok) throw new ProviderError('PROVIDER_ERROR');
    let body: { choices?: { message?: { content?: unknown } }[]; usage?: { prompt_tokens?: unknown; completion_tokens?: unknown } };
    try {
      body = (await response.json()) as typeof body;
    } catch {
      throw new ProviderError('TOOL_OUTPUT_UNRECOGNIZED');
    }
    const content = body.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new ProviderError('TOOL_OUTPUT_UNRECOGNIZED');
    const input = Number(body.usage?.prompt_tokens),
      output = Number(body.usage?.completion_tokens);
    return {
      text: content,
      ...(Number.isFinite(input) && Number.isFinite(output) ? { usage: { inputTokens: input, outputTokens: output } } : {}),
    };
  }
}

export function customHttp(custom: Extract<CustomProvider, { kind: 'http' }>, context: AdapterContext): ProviderAdapter {
  return new HttpAdapter(custom, context);
}
