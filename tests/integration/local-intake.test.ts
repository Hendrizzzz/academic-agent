import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../../apps/agent/src/store/database.ts';
import { handleQuery } from '../../apps/agent/src/transport/queries.ts';

const brief = { title: 'Climate report', course: 'Earth science', due: '2028-02-29', instructions: 'Compare observations.', rubric: 'Use two sources.' };
function setup() {
  const root = mkdtempSync(join(tmpdir(), 'academic-intake-'));
  let store = new Store(root, 'local');
  return {
    request: (op: string, fields = {}) => handleQuery(store, root, { op, ...fields }) as any,
    restart() { store.close(); store = new Store(root, 'local'); },
    db: store.db,
    cleanup() { store.close(); rmSync(root, { recursive: true, force: true }); },
  };
}

test('import preserves source, deadline and rubric across restart and deduplicates retries', t => {
  const s = setup();
  t.after(s.cleanup);
  const created = s.request('assignment.import', { input: brief });
  assert.ok(created?.workId);
  s.restart();
  const again = s.request('assignment.import', { input: brief });
  assert.equal(again.workId, created.workId);
  const rows = s.request('today.list').items;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].course, brief.course);
  assert.equal(rows[0].due, brief.due);
  assert.equal(rows[0].state, 'WAITING_MODEL');
  assert.ok(!JSON.stringify(rows).includes(brief.instructions));
  const view = s.request('folio.get', { workId: created.workId });
  assert.deepEqual(view.assignment, brief);
  assert.equal(view.artifact, null);
});

test('import rejects invalid content and rolls back a failed enqueue', t => {
  const s = setup();
  t.after(s.cleanup);
  for (const invalid of [{ due: '2026-02-29' }, { title: ' ' }, { instructions: 'x'.repeat(24001) },
    { path: 'C:/arbitrary' }, { provider: 'codex' }, { instructions: 'bad\0text' }])
    assert.throws(() => s.request('assignment.import', { input: { ...brief, ...invalid } }), /INVALID_REQUEST/);
  s.db.exec("CREATE TRIGGER fail BEFORE INSERT ON work_orders BEGIN SELECT RAISE(ABORT,'INJECTED'); END;");
  assert.throws(() => s.request('assignment.import', { input: brief }), /INJECTED/);
  for (const table of ['observations','projects','revisions','local_assignments','work_orders'])
    assert.equal(s.db.prepare('SELECT count(*) AS n FROM ' + table).get()?.n, 0);
});

test('settings persist in order and refuse stale, paid or inconsistent changes', t => {
  const s = setup();
  t.after(s.cleanup);
  const defaults = s.request('settings.get');
  assert.deepEqual(defaults.providers, []);
  assert.equal(defaults.intervalMinutes, 30);
  assert.equal(defaults.aiAllowed, false);
  const input = { providers: ['claude','gemini'], writer: 'gemini', reviewer: '', intervalMinutes: 60, aiAllowed: true };
  const saved = s.request('settings.save', { input, version: 0 });
  assert.ok(Date.parse(saved.confirmedAt));
  s.restart();
  assert.deepEqual(s.request('settings.get'), { ...input, confirmedAt: saved.confirmedAt, version: 1 });
  assert.throws(() => s.request('settings.save', { input, version: 0 }), /STALE_COMMAND/);
  for (const invalid of [{ paid: true }, { writer: 'codex' }, { providers: ['gemini','gemini'] }, { intervalMinutes: 2 }, { aiAllowed: 1 }])
    assert.throws(() => s.request('settings.save', { version: 1, input: { ...input, ...invalid } }), /INVALID_REQUEST/);
  assert.equal(s.request('settings.save', { version: 1, input: { ...input, aiAllowed: false } }).confirmedAt, null);
});
