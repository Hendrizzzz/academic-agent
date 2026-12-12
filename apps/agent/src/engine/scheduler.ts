import { watch, type FSWatcher } from 'node:fs';
import type { Store } from '../store/database.ts';
import { getSettings } from '../transport/intake.ts';
import { inboxPath, scanInbox } from '../sources/import-inbox.ts';

export function startScheduler(store: Store) {
  let watcher: FSWatcher | undefined;
  let hint: NodeJS.Timeout | undefined;
  let interval: NodeJS.Timeout | undefined;
  let stopped = false;
  function check() {
    if (stopped || store.closed) return;
    clearTimeout(hint);
    const result = scanInbox(store);
    if (!watcher) {
      try {
        watcher = watch(inboxPath(store.root), () => {
          clearTimeout(hint);
          hint = setTimeout(background, 750);
        });
        watcher.on('error', () => {
          watcher?.close();
          watcher = undefined;
        });
      } catch { /* Periodic retry still runs if this volume cannot be watched. */ }
    }
    return result;
  }
  function background() {
    try { check(); }
    catch { if (store.closed) close(); }
  }
  function reschedule() {
    clearInterval(interval);
    interval = setInterval(background, getSettings(store).intervalMinutes * 60000);
  }
  // The engine can outlive Electron and its powerMonitor. Windows may pause
  // relative timers during sleep, so compare wall time between ticks too.
  let lastTick = Date.now();
  const wake = setInterval(() => {
    const now = Date.now();
    if (now - lastTick > 45000) background();
    lastTick = now;
  }, 30000);
  function close() {
    clearInterval(wake);
    stopped = true;
    clearTimeout(hint);
    clearInterval(interval);
    watcher?.close();
  }
  check();
  reschedule();
  return { check, reschedule, close };
}
