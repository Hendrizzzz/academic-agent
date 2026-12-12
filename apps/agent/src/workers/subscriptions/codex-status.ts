import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { workerEnvironment } from '../shared/environment.ts';
import type { CodexStatusSnapshot } from './codex-evidence.ts';

// Read-only status over `codex app-server` stdio. It sends initialize and three
// read requests, then stops the server. It never starts a thread or turn, never
// refreshes or reads tokens, and never opts into reserve or reset-credit actions.

export interface StatusProcess {
  readonly stdin: Writable;
  readonly stdout: Readable;
  kill(): boolean;
  on(event: 'error' | 'close', listener: (...args: unknown[]) => void): unknown;
}

const READS = [
  ['account/read', { refreshToken: false }],
  ['account/rateLimits/read', { excludeResetCreditDetails: true }],
  ['model/list', { includeHidden: false, limit: 100 }],
] as const;

export function requestCodexStatus(child: StatusProcess, timeoutMs: number) {
  return new Promise<Pick<CodexStatusSnapshot, 'account' | 'rateLimits' | 'models'>>((resolve, reject) => {
    const pending = new Map<number, (result: unknown) => void>();
    let buffer = '';
    let done = false;
    const stop = (error?: Error, value?: Pick<CodexStatusSnapshot, 'account' | 'rateLimits' | 'models'>) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.stdout.removeListener('data', onData);
      try { child.stdin.end(); } catch { /* already closed */ }
      child.kill();
      if (error) reject(error); else resolve(value!);
    };
    const failed = () => stop(new Error('STATUS_UNAVAILABLE'));
    const timer = setTimeout(failed, timeoutMs);
    let nextId = 1;
    const call = (method: string, params: unknown) => new Promise<unknown>(done => {
      const id = nextId++;
      pending.set(id, done);
      child.stdin.write(JSON.stringify({ id, method, params }) + '\n');
    });
    function onData(chunk: Buffer | string) {
      buffer += String(chunk);
      if (buffer.length > 4 * 1024 * 1024) return failed();
      let newline: number;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) continue;
        let message: { id?: unknown; method?: unknown; result?: unknown; error?: unknown };
        try { message = JSON.parse(line); } catch { return failed(); }
        // Notifications and server-initiated requests are ignored; status reads need neither.
        if (typeof message.id !== 'number' || message.method !== undefined) continue;
        const handler = pending.get(message.id);
        if (!handler) continue;
        pending.delete(message.id);
        if (message.error !== undefined || message.result === undefined) return failed();
        handler(message.result);
      }
    }
    child.stdout.on('data', onData);
    child.stdin.on('error', failed);
    child.stdout.on('error', failed);
    child.on('error', failed);
    child.on('close', () => { if (!done) failed(); });
    (async () => {
      await call('initialize', {
        clientInfo: { name: 'academic_agent_status', title: null, version: '0' },
        capabilities: { experimentalApi: false, requestAttestation: false },
      });
      child.stdin.write(JSON.stringify({ method: 'initialized' }) + '\n');
      const results: unknown[] = [];
      for (const [method, params] of READS) results.push(await call(method, params));
      stop(undefined, { account: results[0], rateLimits: results[1], models: results[2] });
    })().catch(failed);
  });
}

// Empty environment plus the profile paths Codex needs to find its own saved
// sign-in. API keys and billing overrides are never inherited.
export function codexEnvironment(source: NodeJS.ProcessEnv, privateTemp: string): NodeJS.ProcessEnv {
  const home = homedir();
  return {
    ...workerEnvironment(source), USERPROFILE: home, HOME: home,
    APPDATA: join(home, 'AppData', 'Roaming'), LOCALAPPDATA: join(home, 'AppData', 'Local'),
    TEMP: privateTemp, TMP: privateTemp, NO_COLOR: '1',
  };
}

export function hashExecutable(file: string): string {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

// Real status reader. It runs only `--version` and the app-server reads above.
export function createCodexStatusReader(executable: string, timeoutMs = 30_000) {
  return async (): Promise<CodexStatusSnapshot> => {
    const executableHash = hashExecutable(executable);
    const cwd = mkdtempSync(join(tmpdir(), 'academic-codex-status-'));
    try {
      const env = codexEnvironment(process.env, cwd);
      const version = await new Promise<string>((resolve, reject) => execFile(executable, ['--version'], {
        shell: false, windowsHide: true, cwd, env, timeout: timeoutMs, maxBuffer: 65536, encoding: 'utf8',
      }, (error, stdout) => error ? reject(new Error('STATUS_UNAVAILABLE')) : resolve(stdout.trim())));
      const child = spawn(executable, ['app-server', '--listen', 'stdio://'], {
        shell: false, windowsHide: true, cwd, env, stdio: ['pipe', 'pipe', 'ignore'],
      });
      const reads = await requestCodexStatus(child as unknown as StatusProcess, timeoutMs);
      if (hashExecutable(executable) !== executableHash) throw new Error('STATUS_UNAVAILABLE');
      return { version, executableHash, ...reads };
    } finally {
      rmSync(cwd, { recursive: true, force: true, maxRetries: 2 });
    }
  };
}
