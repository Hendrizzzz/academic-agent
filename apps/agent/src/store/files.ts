import { renameSync } from 'node:fs';

// Bounded retries for transient Windows sharing/antivirus locks. Keep the
// original error on exhaustion; never remove a prior version to force a move.
export function renameWithRetry(source: string, destination: string) {
  for (let attempt = 0; ; attempt++) {
    try { renameSync(source, destination); return; }
    catch (error) {
      if (attempt >= 4 || !['EBUSY', 'EPERM', 'EACCES'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20 * 2 ** attempt);
    }
  }
}
