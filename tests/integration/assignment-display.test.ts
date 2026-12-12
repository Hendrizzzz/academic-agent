import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Store } from '../../apps/agent/src/store/database.ts';
import { handleQuery } from '../../apps/agent/src/transport/queries.ts';
import type { TodayItem, FolioView } from '../../apps/desktop/src/model.ts';

test('Today and Folio show the imported label and deadline after reopening the store', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'assignment-display-'));
  let store = new Store(root, 'local');
  t.after(() => {
    store.close();
    rmSync(root, { recursive: true, force: true });
  });
  store.createProject('project');
  const observation = store.ingestObservation({
    identity: { kind: 'import', importId: 'local-file', originLabel: 'Essay brief' },
    url: null, snapshot: { path: 'private.txt', sha256: 'a'.repeat(64) },
    observedAt: new Date().toISOString(), permission: 'read', freshness: 'current',
    pagination: { complete: true }, coverage: [], parentIds: [],
  });
  store.createRevision('project', 'opaque-id', {
    origin: 'formal', observationIds: [observation.id], sourceSpans: [], criteria: [],
    due: { instant: null, dateOnly: '2027-01-04', timeZone: null },
    confidence: null, conflicts: [], policyRequirements: [], humanRequirements: [],
  });
  const work = store.enqueueWork('project', 'opaque-id');
  store.close();
  store = new Store(root, 'local');
  const today = handleQuery(store, root, { op: 'today.list' }) as { items: TodayItem[] };
  const folio = handleQuery(store, root, { op: 'folio.get', workId: work.id }) as FolioView;
  for (const view of [today.items[0], folio.work]) {
    assert.equal(view.title, 'Essay brief');
    assert.equal(view.due, '2027-01-04');
    assert.ok(!JSON.stringify(view).includes('private.txt'));
  }
});
