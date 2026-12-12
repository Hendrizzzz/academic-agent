import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { registerOwnedProcess, terminateOwnedTree } from '../shared/process-tree.ts';
import { codexEnvironment } from './codex-status.ts';

// Fixed codex exec invocation for one prompt. The prompt goes over stdin, never
// argv. Model tools are disabled where Codex 0.177.3 offers a switch, and any
// tool event in the output rejects the reply (see parseExecEvents).
const DISABLED_FEATURES = [
  'shell_tool', 'unified_exec', 'apps', 'plugins', 'remote_plugin', 'browser_use', 'browser_use_external',
  'in_app_browser', 'computer_use', 'image_generation', 'view_image', 'hooks', 'goals', 'multi_agent',
  'tool_suggest', 'sleep_tool', 'memories',
];

export function codexExecArguments(model: string, cwd: string): string[] {
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(model)) throw new Error('MODEL_INVALID');
  return [
    'exec', '--json', '--ephemeral', '--ignore-user-config', '--ignore-rules', '--skip-git-repo-check',
    '--color', 'never', '--sandbox', 'read-only', '--model', model, '--cd', cwd,
    ...DISABLED_FEATURES.flatMap(feature => ['--disable', feature]),
    '-c', 'web_search="disabled"', '-c', 'approval_policy="never"',
    '-',
  ];
}

const QUIET_ITEMS = new Set(['agent_message', 'reasoning', 'todo_list']);

// Accepts exactly one completed turn with exactly one final agent message.
export function parseExecEvents(jsonl: string): string {
  const messages: string[] = [];
  let state: 'initial' | 'thread' | 'active' | 'complete' = 'initial';
  for (const line of jsonl.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let event: { type?: unknown; item?: { type?: unknown; text?: unknown } };
    try { event = JSON.parse(line); } catch { throw new Error('OUTPUT_INVALID'); }
    if (!event || typeof event.type !== 'string') throw new Error('OUTPUT_INVALID');
    if (event.type === 'turn.failed' || event.type === 'error') throw new Error('TURN_FAILED');
    if (event.type === 'thread.started' && state === 'initial') state = 'thread';
    else if (event.type === 'turn.started' && state === 'thread') state = 'active';
    else if (event.type === 'turn.completed' && state === 'active') state = 'complete';
    else if (state === 'active' && ['item.started', 'item.updated', 'item.completed'].includes(event.type)) {
      const kind = event.item?.type;
      if (typeof kind !== 'string') throw new Error('OUTPUT_INVALID');
      if (!QUIET_ITEMS.has(kind)) throw new Error('TOOL_USE_DETECTED');
      if (event.type === 'item.completed' && kind === 'agent_message') {
        if (typeof event.item!.text !== 'string') throw new Error('OUTPUT_INVALID');
        messages.push(event.item!.text as string);
      }
    } else throw new Error('OUTPUT_INVALID');
  }
  if (state !== 'complete' || messages.length !== 1 || !messages[0].trim()) throw new Error('OUTPUT_INVALID');
  return messages[0];
}

export interface ExecOptions {
  readonly executable: string;
  readonly model: string;
  readonly timeoutMs?: number;
  readonly maxOutputBytes?: number;
}

// Real runner. Not exercised by unit tests; a live call needs separate authorization.
export function createCodexExecutor(options: ExecOptions) {
  return (text: string, signal: AbortSignal): Promise<string> => new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const cwd = mkdtempSync(join(tmpdir(), 'academic-codex-'));
    const child = spawn(options.executable, codexExecArguments(options.model, cwd), {
      shell: false, windowsHide: true, cwd, env: codexEnvironment(process.env, cwd), stdio: ['pipe', 'pipe', 'ignore'],
    });
    let settled = false;
    const chunks: Buffer[] = [];
    let size = 0;
    const finish = (error?: Error, value?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      if (child.exitCode === null && child.pid) {
        try { terminateOwnedTree(child.pid, process.env.SystemRoot ?? 'C:\\Windows'); } catch { child.kill(); }
      }
      rmSync(cwd, { recursive: true, force: true, maxRetries: 2 });
      if (error) reject(error); else resolve(value!);
    };
    const abort = () => finish(new Error('ABORTED'));
    const timer = setTimeout(() => finish(new Error('TIMEOUT')), options.timeoutMs ?? 10 * 60 * 1000);
    signal.addEventListener('abort', abort, { once: true });
    child.on('error', () => finish(new Error('SPAWN_FAILED')));
    try { registerOwnedProcess(child); } catch { return finish(new Error('SPAWN_FAILED')); }
    child.stdout!.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > (options.maxOutputBytes ?? 4 * 1024 * 1024)) return finish(new Error('OUTPUT_TOO_LARGE'));
      chunks.push(chunk);
    });
    child.on('close', code => {
      if (code !== 0) return finish(new Error('TURN_FAILED'));
      try { finish(undefined, parseExecEvents(Buffer.concat(chunks).toString('utf8'))); }
      catch (error) { finish(error as Error); }
    });
    child.stdin!.on('error', () => finish(new Error('SPAWN_FAILED')));
    child.stdin!.end(text, 'utf8');
  });
}
