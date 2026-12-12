import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { Store } from '../../apps/agent/src/store/database.ts';
import { startScheduler } from '../../apps/agent/src/engine/scheduler.ts';
import { inboxPath } from '../../apps/agent/src/sources/import-inbox.ts';
import { saveSettings } from '../../apps/agent/src/transport/intake.ts';

test('detached scheduler catches a clock gap, respects changed intervals and stops', t => {
  const root = mkdtempSync(join(tmpdir(), 'academic-schedule-'));
  const store = new Store(root, 'local');
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: Date.now() });
  const scheduler = startScheduler(store);
  t.after(() => { scheduler.close(); store.close(); rmSync(root, { recursive: true, force: true }); });
  const put = (name: string) => writeFileSync(join(inboxPath(root), name + '.txt'), name);
  put('Wake');
  t.mock.timers.tick(30000);
  assert.equal(store.todayRows().length, 0);
  // Simulate Windows suspending timers while the wall clock advances.
  t.mock.timers.setTime(Date.now() + 300000);
  t.mock.timers.tick(30000);
  assert.equal(store.todayRows().length, 1);
  saveSettings(store, { providers: [], writer: '', reviewer: '', intervalMinutes: 15, aiAllowed: false }, 0);
  scheduler.reschedule();
  put('Periodic');
  for (let i = 0; i < 29; i++) t.mock.timers.tick(30000);
  assert.equal(store.todayRows().length, 1);
  t.mock.timers.tick(30000);
  assert.equal(store.todayRows().length, 2);
  scheduler.close();
  put('Stopped');
  t.mock.timers.tick(1800000);
  assert.equal(store.todayRows().length, 2);
});
