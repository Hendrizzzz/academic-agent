import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

export function listenerOwnedBy(snapshot: string, port: number, pid: number): boolean {
  if (
    !Number.isSafeInteger(port) ||
    port <= 0 ||
    port > 65535 ||
    !Number.isSafeInteger(pid) ||
    pid <= 0
  )
    return false;
  const listeners = snapshot
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/))
    .filter(
      (fields) =>
        fields.length === 5 &&
        fields[0] === 'TCP' &&
        fields[3] === 'LISTENING' &&
        fields[1].endsWith(':' + port),
    );
  return (
    listeners.length === 1 &&
    listeners[0][1] === '127.0.0.1:' + port &&
    Number(listeners[0][4]) === pid
  );
}

// This is an OS observation, not process authority. Callers must obtain the PID
// from their own live spawn and retain that process handle before using it.
export function nativeListenerOwned(port: number, pid: number): boolean {
  const systemRoot = process.env.SystemRoot;
  if (
    process.platform !== 'win32' ||
    !systemRoot ||
    !Number.isSafeInteger(port) ||
    port <= 0 ||
    port > 65535 ||
    !Number.isSafeInteger(pid) ||
    pid <= 0
  )
    return false;
  const result = spawnSync(join(systemRoot, 'System32', 'netstat.exe'), ['-ano'], {
    env: { SystemRoot: systemRoot, WINDIR: systemRoot },
    windowsHide: true,
    timeout: 10000,
    encoding: 'utf8',
    maxBuffer: 1048576,
  });
  return result.status === 0 && listenerOwnedBy(result.stdout, port, pid);
}
