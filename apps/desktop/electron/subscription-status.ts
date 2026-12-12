import { execFile } from 'node:child_process';
import { lstatSync, mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { workerEnvironment } from '../../agent/src/workers/shared/environment.ts';

type Service = 'claude' | 'codex' | 'gemini';
type Status = 'SIGNED_IN' | 'INSTALLED' | 'NOT_FOUND' | 'UNVERIFIED';

// Status is deliberately separate from route eligibility. Never return CLI text,
// account labels or diagnostics to the renderer.
export function parseStatus(service: Service, text: string): Status {
  if (service === 'claude') {
    try {
      const data = JSON.parse(text);
      if (data?.loggedIn === true && data.authMethod === 'claude.ai' && data.apiProvider === 'firstParty')
        return 'SIGNED_IN';
    } catch { /* Unsupported output. */ }
  }
  if (service === 'codex' && text.trim() === 'Logged in using ChatGPT') return 'SIGNED_IN';
  if (service === 'gemini' && /^\d+\.\d+\.\d+$/.test(text.trim())) return 'INSTALLED';
  return 'UNVERIFIED';
}

const pending = new Map<Service, Promise<Status>>();
export async function checkSubscription(service: unknown): Promise<Status> {
  if (service !== 'claude' && service !== 'codex' && service !== 'gemini') throw new Error('INVALID_REQUEST');
  const active = pending.get(service);
  if (active) return active;
  const result = probe(service).finally(() => pending.delete(service));
  pending.set(service, result);
  return result;
}

async function probe(service: Service): Promise<Status> {
  if (process.platform !== 'win32') return 'NOT_FOUND';
  const home = homedir();
  const local = join(home, 'AppData', 'Local');
  const roaming = join(home, 'AppData', 'Roaming');
  const commands: Record<Service, [string, string[]]> = {
    claude: [join(home, '.local/bin/claude.exe'), ['auth', 'status', '--json']],
    codex: [join(roaming, 'npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe'), ['login', 'status']],
    gemini: [join(local, 'agy/bin/agy.exe'), ['--version']],
  };
  const [file, args] = commands[service];
  try {
    if (!lstatSync(file).isFile()) return 'NOT_FOUND';
  } catch { return 'NOT_FOUND'; }
  const cwd = mkdtempSync(join(tmpdir(), 'academic-provider-check-'));
  try {
    return await new Promise<Status>(resolve => {
      execFile(file, args, {
        shell: false, windowsHide: true, cwd, timeout: service === 'gemini' ? 45000 : 20000, maxBuffer: 65536, encoding: 'utf8',
        env: { ...workerEnvironment(process.env), USERPROFILE: home, HOME: home,
          TEMP: cwd, TMP: cwd, LOCALAPPDATA: local, APPDATA: roaming,
          CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1' },
      }, (error, stdout, stderr) => {
        if (error) return resolve('UNVERIFIED');
        resolve(parseStatus(service, service === 'codex' ? stdout + stderr : stdout));
      });
    });
  } finally {
    rmSync(cwd, { recursive: true, force: true, maxRetries: 2 });
  }
}
