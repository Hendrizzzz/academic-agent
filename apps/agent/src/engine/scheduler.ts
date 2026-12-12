import { watch, type FSWatcher } from 'node:fs';
import type { Store } from '../store/database.ts';
import { getSettings } from '../transport/intake.ts';
import { inboxPath, scanInbox } from '../sources/import-inbox.ts';

type Prepare = (store: Store, workId: string) => Promise<unknown>;

export function startScheduler(store: Store, prepare?: Prepare) {
  let draining: Promise<void> | undefined;
  let repeat = false;
  // A pass attempts each ready item at most once. New activity during an
  // asynchronous render requests another pass, never a competing attempt.
  async function drain() {
    repeat = false;
    const choices = getSettings(store);
    if (!prepare || !choices.providers.length) return;
    const due = store.db.prepare(`SELECT w.id FROM work_orders w
      JOIN local_assignments a ON a.revision_id=w.requirement_revision_id AND a.profile_id=w.profile_id
      WHERE w.profile_id=? AND w.state IN ('READY_TO_PREPARE','RETRYING','WAITING_MODEL')
      AND w.current_attempt_id IS NULL AND (w.retry_at IS NULL OR w.retry_at <= ?)
      ORDER BY CASE WHEN json_valid(a.snapshot) THEN nullif(json_extract(a.snapshot,'$.due'),'') END
      ASC NULLS LAST, w.created_at, w.rowid`).all(store.profileId, new Date().toISOString());
    for (const row of due) {
      if (stopped || store.closed || getSettings(store).version !== choices.version) return;
      const id = String(row.id);
      const current = store.getWork(id);
      if (!current || !['READY_TO_PREPARE','RETRYING','WAITING_MODEL'].includes(current.state)) continue;
      try { await prepare(store, id); }
      catch { /* An unavailable adapter or unreadable brief cannot starve the next assignment. */ }
      if (stopped || store.closed) return;
      if (getSettings(store).version === choices.version) {
        store.db.prepare(`UPDATE work_orders SET retry_at=? WHERE id=? AND profile_id=?
          AND current_attempt_id IS NULL AND state IN ('READY_TO_PREPARE','RETRYING','WAITING_MODEL')
          AND (retry_at IS NULL OR retry_at<=?)`).run(new Date(Date.now() + 300000).toISOString(),
            id, store.profileId, new Date().toISOString());
      }
    }
  }
  function kick(): Promise<void> {
    if (!prepare || stopped || store.closed) return Promise.resolve();
    if (draining) { repeat = true; return draining; }
    draining = Promise.resolve().then(async () => {
      try {
        while (!stopped && !store.closed) {
          await drain();
          if (!repeat) break;
        }
      } finally { draining = undefined; }
    });
    return draining;
  }
  function notify() {
    void kick().catch(() => { if (store.closed) close(); });
  }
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
    notify();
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
    else notify();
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
  return { check, reschedule, close, kick, notify };
}
