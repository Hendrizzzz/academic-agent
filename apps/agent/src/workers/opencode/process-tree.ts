import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

// Only processes the engine itself spawned may be terminated. The registry holds
// the PID of each owned child until it closes, so PID reuse by an unrelated process
// after exit cannot be targeted, and shared/foreign processes are never touched.
const owned = new Set<number>();

export interface OwnedChild {
  readonly pid?: number;
  readonly exitCode: number | null;
  readonly signalCode: NodeJS.Signals | null;
  once(event: 'close', listener: () => void): unknown;
}

export function registerOwnedProcess(child: OwnedChild): void {
  const pid = child.pid;
  if (!Number.isSafeInteger(pid) || (pid as number) <= 4 || pid === process.pid)
    throw new Error('OWNED_TREE_UNAVAILABLE');
  owned.add(pid as number);
  child.once('close', () => owned.delete(pid as number));
}

function systemTool(systemRoot: string, relative: string[]): string {
  return join(systemRoot, ...relative);
}

// Windows process table via the inbox PowerShell (fixed script, no interpolation).
export function listDescendants(rootPid: number, systemRoot: string): number[] {
  const script =
    "$ErrorActionPreference='Stop';Get-CimInstance Win32_Process | ForEach-Object { '{0} {1}' -f $_.ProcessId,$_.ParentProcessId }";
  const result = spawnSync(
    systemTool(systemRoot, ['System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe']),
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 4 * 1024 * 1024 },
  );
  if (result.error || result.status !== 0) throw new Error('OWNED_TREE_UNAVAILABLE');
  const children = new Map<number, number[]>();
  for (const line of result.stdout.split(/\r?\n/)) {
    const match = /^(\d+) (\d+)$/.exec(line.trim());
    if (!match) continue;
    const [pid, parent] = [Number(match[1]), Number(match[2])];
    children.set(parent, [...(children.get(parent) ?? []), pid]);
  }
  const found: number[] = [];
  const pending = [rootPid];
  while (pending.length > 0) {
    for (const child of children.get(pending.pop() as number) ?? [])
      if (!found.includes(child) && child !== rootPid) {
        found.push(child);
        pending.push(child);
      }
  }
  return found;
}

export function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

// Terminates one registered child and its entire descendant tree, then verifies
// that no recorded member survives. Throws OWNED_TREE_KILL_FAILED otherwise.
export function terminateOwnedTree(pid: number, systemRoot: string): number[] {
  if (!Number.isSafeInteger(pid) || !owned.has(pid)) throw new Error('OWNED_TREE_NOT_OWNED');
  let members: number[] = [];
  try {
    members = listDescendants(pid, systemRoot);
  } catch {
    // Enumeration is evidence, not a precondition for killing the owned tree.
  }
  const result = spawnSync(systemTool(systemRoot, ['System32', 'taskkill.exe']), ['/PID', String(pid), '/T', '/F'], {
    windowsHide: true,
    timeout: 10000,
    encoding: 'utf8',
    maxBuffer: 65536,
  });
  const deadline = Date.now() + 5000;
  const everyone = [pid, ...members];
  while (everyone.some(processAlive) && Date.now() < deadline)
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  // taskkill reports failure when the target already exited; survivors are the test.
  if (everyone.some(processAlive) || (result.error && processAlive(pid)))
    throw new Error('OWNED_TREE_KILL_FAILED');
  return members;
}
