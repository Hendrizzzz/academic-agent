import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { profileLocation } from '../../apps/agent/src/transport/profile.ts';
import { Store } from '../../apps/agent/src/store/database.ts';
import { startScheduler } from '../../apps/agent/src/engine/scheduler.ts';
import { saveSettings, importAssignment } from '../../apps/agent/src/transport/intake.ts';
import { inboxPath } from '../../apps/agent/src/sources/import-inbox.ts';
import { prepareLocal, type LocalAdapter } from '../../apps/agent/src/engine/preparation.ts';
import { issueSyntheticPublicGrant } from '../../apps/agent/src/documents/grants.ts';
import { routeEvidence } from '../fixtures/opencode/route-evidence.ts';
import { discoverRenderer } from '../../apps/agent/src/artifacts/render.ts';

const settings = { providers: ['codex'], writer: '', reviewer: '', intervalMinutes: 30, aiAllowed: true };
const brief = { title: 'Water', instructions: 'Explain evaporation.', rubric: '', course: '', due: '' };
function setup(t: import('node:test').TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'academic-auto-'));
  const store = new Store(root, profileLocation(root).profileId);
  saveSettings(store, settings, 0);
  t.after(() => { store.close(); rmSync(root, { recursive: true, force: true }); });
  return store;
}

test('due order, coalesced scans, pause, durable backoff and settings change', async t => {
  const store = setup(t);
  const put = (due: string) => importAssignment(store, { ...brief, due }).workId;
  const late = put('2027-06-01'), early = put('2027-01-02'), paused = put('2027-01-01');
  store.pause(paused);
  const calls: string[] = [];
  const scheduler = startScheduler(store, async (_, id) => {
    calls.push(id);
    if (id === early) throw new Error('offline');
  });
  try {
    await Promise.all([scheduler.kick(), scheduler.kick()]);
    assert.deepEqual(calls, [early, late]);
    assert.ok(store.getWork(early)?.retry_at);
    await scheduler.kick();
    assert.deepEqual(calls, [early, late]);
    saveSettings(store, { ...settings, providers: [] }, 1);
    scheduler.reschedule();
    await scheduler.kick();
    assert.equal(calls.length, 2);
    assert.equal(store.getWork(paused)?.state, 'PAUSED');
  } finally { scheduler.close(); }
});

test('private inbox to checked editable document with synthetic replies and real rendering', async t => {
  try { discoverRenderer(); } catch { return t.skip('Renderer unavailable'); }
  const store = setup(t);
  const calls: string[] = [];
  const adapter: LocalAdapter = {
    id: 'codex', providerId: 'fixture', modelId: 'free', accountId: 'synthetic-account',
    inspect: () => ({ connected: true, cost: 'INCLUDED', termsKnown: true, context: 100000, roles: ['write', 'check'] }),
    authorize(scope, expiresAt) {
      return { evidence: routeEvidence(), publicSyntheticGrant: issueSyntheticPublicGrant({
        authority: 'OWNER_AUTHORIZED_SYNTHETIC_PUBLIC', authorizationId: 'synthetic-local', scope, expiresAt,
      }) };
    },
    async prompt(text) {
      calls.push(text);
      const quote = 'Evaporation changes liquid water into water vapor';
      if (text.includes('Section title:')) return '## Response\n\n' + quote + ' [@cycle].\n\n---REFERENCES---\n' +
        JSON.stringify([{ id: 'cycle', packetReferenceId: 'source-1', title: 'Cycle', locator: 'source:source-1' }]);
      return JSON.stringify([{ criterionId: 'instructions', verdict: 'SUPPORTED', evidence: [{ sectionId: 'response', quote }] }]);
    }
  };
  const path = join(inboxPath(store.root), 'Water.md');
  writeFileSync(path, 'Explain evaporation.\n\n## Reference: Cycle\nEvaporation changes liquid water into water vapor.');
  let missing: readonly string[] = [];
  const scheduler = startScheduler(store, async (db, id) => {
    const result = await prepareLocal(db, id, [adapter], 'SANITIZED_FIXTURE');
    if (result?.status === 'PUBLISHED') missing = [...result.report.unresolved, ...result.report.render.filter(x => x.status !== 'PASS').map(x => x.detail)];
  });
  try {
    await scheduler.kick();
    const work = store.todayRows()[0];
    assert.equal(calls.length, 2);
    assert.match(calls[0], /Explain evaporation/);
    assert.deepEqual(missing, []);
    assert.equal(work.state, 'PREPARED_PRIVATE');
    assert.ok(store.latestArtifact(work.id)?.path.endsWith('.docx'));
    assert.ok(existsSync(store.latestArtifact(work.id)!.path));
    scheduler.check();
    await scheduler.kick();
    assert.equal(calls.length, 2);
  } finally { scheduler.close(); }
});
