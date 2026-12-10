import { spawn } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync } from 'node:fs';
import { delimiter, dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { registerOwnedProcess, terminateOwnedTree } from '../workers/process-tree.ts';

// Runs an AI command-line tool. Never through a shell: the executable and its fixed arguments come
// from trusted code or the student's settings, and the prompt travels on standard input only, so no
// assignment text or model output can become a command, flag or file name.

// Variables that would switch a tool from the student's own sign-in to pay-per-use billing, or carry
// developer-harness settings into a student's work. They are removed from every worker environment.
const BILLING_OR_DEVELOPER = [
  /API_KEY$/i,
  /AUTH_TOKEN$/i,
  /^ANTHROPIC_/i,
  /^CLAUDE_CODE_/i,
  /^CLAUDECODE$/i,
  /^OPENAI_/i,
  /^CODEX_/i,
  /^GEMINI_/i,
  /^GOOGLE_(API_KEY|CLOUD_|GENAI_|APPLICATION_CREDENTIALS)/i,
  /^VERTEX/i,
  /^AWS_/i,
  /^AZURE_/i,
  /^OPENCODE/i,
  /^NODE_OPTIONS$/i,
];

export function workerEnvironment(source: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const environment: Record<string, string> = {};
  for (const [name, value] of Object.entries(source))
    if (value !== undefined && !BILLING_OR_DEVELOPER.some((pattern) => pattern.test(name))) environment[name] = value;
  environment.NO_COLOR = '1';
  return environment;
}

// Finds a program on PATH the way a user typing its name would, without a shell.
export function findOnPath(name: string, environment: NodeJS.ProcessEnv = process.env): string | undefined {
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(name)) return undefined;
  const directories = (environment.PATH ?? environment.Path ?? '').split(delimiter).filter((entry) => isAbsolute(entry));
  for (const directory of directories)
    for (const extension of ['.exe', '.cmd'])
      try {
        const candidate = join(directory, name + extension);
        if (existsSync(candidate) && lstatSync(candidate).isFile()) return candidate;
      } catch {
        // unreadable PATH entry
      }
  return undefined;
}

// npm installs command-line tools as .cmd shims, which only cmd.exe can run. Rather than use a shell,
// read the shim and run its JavaScript entry with Node directly. Anything else is refused.
export function resolveLauncher(executable: string, environment: NodeJS.ProcessEnv = process.env): { file: string; prefix: string[] } {
  if (!isAbsolute(executable) || !existsSync(executable) || !lstatSync(executable).isFile()) throw new Error('PROVIDER_UNAVAILABLE');
  const extension = extname(executable).toLowerCase();
  if (extension === '.exe') return { file: executable, prefix: [] };
  if (extension !== '.cmd') throw new Error('COMMAND_NOT_ALLOWED');
  const shim = readFileSync(executable, 'utf8');
  const match = /"%(?:~dp0|dp0%)\\([^"%]+)"\s+%\*/i.exec(shim);
  if (!match) throw new Error('COMMAND_NOT_ALLOWED');
  const script = resolve(dirname(executable), match[1]);
  if (!script.startsWith(dirname(executable) + '\\') || !existsSync(script) || /\.(cmd|bat|ps1|exe)$/i.test(script))
    throw new Error('COMMAND_NOT_ALLOWED');
  const bundled = join(dirname(executable), 'node.exe');
  const node = existsSync(bundled) ? bundled : findOnPath('node', environment);
  if (!node) throw new Error('PROVIDER_UNAVAILABLE');
  return { file: node, prefix: [script] };
}

export interface CommandResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

function systemRoot(): string {
  return process.env.SystemRoot ?? process.env.SYSTEMROOT ?? 'C:\\Windows';
}

export async function runCommand(input: {
  executable: string;
  args: readonly string[];
  stdin: string;
  cwd: string;
  signal: AbortSignal;
  timeoutMs?: number;
  maxOutputBytes?: number;
  environment?: Record<string, string>;
}): Promise<CommandResult> {
  if (input.signal.aborted) throw new Error('WORKER_CANCELLED');
  if (input.args.some((arg) => typeof arg !== 'string' || /[\x00-\x1f]/.test(arg))) throw new Error('COMMAND_NOT_ALLOWED');
  const environment = input.environment ?? workerEnvironment();
  const launcher = resolveLauncher(input.executable, environment);
  mkdirSync(input.cwd, { recursive: true });
  const limit = input.maxOutputBytes ?? 8 * 1024 * 1024;
  const child = spawn(launcher.file, [...launcher.prefix, ...input.args], {
    cwd: input.cwd,
    env: environment,
    shell: false,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  if (child.pid) registerOwnedProcess(child);
  return await new Promise<CommandResult>((resolvePromise, reject) => {
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    let size = 0;
    let settled = false;
    const kill = () => {
      if (child.pid && child.exitCode === null)
        try {
          terminateOwnedTree(child.pid, systemRoot());
        } catch {
          child.kill();
        }
    };
    const finish = (error: Error | undefined, result?: CommandResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      input.signal.removeEventListener('abort', onAbort);
      if (error) reject(error);
      else resolvePromise(result!);
    };
    const onAbort = () => {
      kill();
      finish(new Error('WORKER_CANCELLED'));
    };
    const timer = setTimeout(() => {
      kill();
      finish(new Error('WORKER_TIMEOUT'));
    }, input.timeoutMs ?? 10 * 60 * 1000);
    input.signal.addEventListener('abort', onAbort, { once: true });
    const collect = (target: Buffer[]) => (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        kill();
        finish(new Error('TOOL_OUTPUT_UNRECOGNIZED'));
        return;
      }
      target.push(chunk);
    };
    child.stdout.on('data', collect(out));
    child.stderr.on('data', collect(err));
    child.on('error', () => finish(new Error('PROVIDER_UNAVAILABLE')));
    child.on('close', (code) =>
      finish(undefined, { code, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8') }),
    );
    child.stdin.on('error', () => undefined);
    child.stdin.end(input.stdin, 'utf8');
  });
}
