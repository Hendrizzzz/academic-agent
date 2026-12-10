import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../../apps/agent/src/store/database.ts';
import { profileLocation } from '../../apps/agent/src/transport/profile.ts';
import { startEngineService } from '../../apps/agent/src/engine/service.ts';
import { DEFAULT_AUTONOMY, loadAutonomy, saveAutonomy, scanFolder, validateAutonomy } from '../../apps/agent/src/sources/watched-folder.ts';
import { getAssignment } from '../../apps/agent/src/engine/assignments.ts';
import type { ProviderAdapter } from '../../apps/agent/src/providers/adapters.ts';
import { fakeAdapter, settings } from '../fixtures/providers/fake.ts';

// M2-01. All AI here is SIMULATED (tests/fixtures/providers/fake.ts); rendering is unavailable, so a
// published result is an honest DRAFT_INCOMPLETE. The packets are synthetic, written by the test.

const fixtureRoot = new URL('../fixtures/assignments/report/', import.meta.url);
const assignmentText = readFileSync(new URL('assignment.md', fixtureRoot));
const rubricText = readFileSync(new URL('rubric.json', fixtureRoot));
const referenceNames = ['loc-pdfa.md', 'loc-text.md', 'nara-text.md'];

function setup() {
  const base = mkdtempSync(join(tmpdir(), 'academic-inbox-'));
  const root = join(base, 'profile');
  const watched = join(base, 'School');
  mkdirSync(watched, { recursive: true });
  const store = new Store(root, profileLocation(root).profileId);
  const packet = (relative: string) => {
    const folder = join(watched, ...relative.split('/'));
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'assignment.md'), assignmentText);
    for (const name of referenceNames) writeFileSync(join(folder, name), readFileSync(new URL(`references/${name}`, fixtureRoot)));
    // only assignment file types count; data files like this one are ignored
    writeFileSync(join(folder, 'rubric.json'), rubricText);
    return folder;
  };
  const works = () => store.db.prepare('SELECT id, state, project_id FROM work_orders ORDER BY created_at, rowid').all() as { id: string; state: string; project_id: string }[];
  return {
    base,
    root,
    watched,
    store,
    packet,
    works,
    dispose() {
      store.close();
      rmSync(base, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    },
  };
}

const until = async (check: () => boolean, ms = 30_000) => {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
};

const serviceFor = (t: ReturnType<typeof setup>, adapters: ProviderAdapter[], extra: Record<string, unknown> = {}) =>
  startEngineService(t.store, t.root, {
    renderer: { path: join(t.base, 'no-renderer', 'soffice.exe'), version: 'none' },
    changeDebounceMs: 200,
    // no installed AI tools are looked up: nothing outside the simulated providers runs
    environment: {},
    jobOverrides: { adapters: () => adapters, settings: () => settings(adapters.map((a) => a.id)), sectionTimeoutMs: 20_000, reviewTimeoutMs: 20_000 },
    ...extra,
  });

test('default-30-minute-schedule', () => {
  assert.equal(DEFAULT_AUTONOMY.checkEvery, '30m');
  for (const every of ['15m', '30m', '1h', '1d']) assert.equal(validateAutonomy({ checkEvery: every, folders: [] }).checkEvery, every);
  assert.throws(() => validateAutonomy({ checkEvery: '5m', folders: [] }), /INVALID_SETTINGS/);
  // relative paths, network shares and the engine's own folder are refused
  assert.throws(() => validateAutonomy({ checkEvery: '30m', folders: [{ path: 'School' }] }), /INVALID_SETTINGS/);
  assert.throws(() => validateAutonomy({ checkEvery: '30m', folders: [{ path: '\\\\server\\share' }] }), /INVALID_SETTINGS/);
  assert.throws(() => validateAutonomy({ checkEvery: '30m', folders: [{ path: 'C:\\p\\profile\\x' }] }, 'C:\\p\\profile'), /INVALID_SETTINGS/);
});

test('new-packet-no-prompt', async () => {
  const t = setup();
  const writer = fakeAdapter('writer');
  // Finished work already in the folder stays untouched.
  t.packet('CS 413/Final/Old Activity');
  saveAutonomy(t.store, t.root, { checkEvery: '30m', folders: [{ path: t.watched, includeExisting: false }] });
  const service = serviceFor(t, [writer]);
  try {
    await until(() => (t.store.db.prepare("SELECT COUNT(*) AS n FROM source_observations WHERE state='BASELINE'").get() as { n: number }).n === 1);
    assert.equal(t.works().length, 0);
    // A new activity appears; nobody prompts anything.
    t.packet('CS 413/Final/New Activity');
    await until(() => t.works().length === 1);
    const work = t.works()[0];
    const assignment = getAssignment(t.store, t.store.getWork(work.id)!.requirement_revision_id)!;
    assert.equal(assignment.title, 'New Activity');
    assert.equal(assignment.course, 'CS 413');
    assert.equal(assignment.material, 'COURSEWORK');
    await until(() => ['DRAFT_INCOMPLETE', 'PREPARED_PRIVATE'].includes(t.store.getWork(work.id)!.state), 15_000).catch((e) => { console.log(t.store.getWork(work.id)); throw e; });
    assert.ok(writer.calls.length > 0);
  } finally {
    await service.stop();
    t.dispose();
  }
});

test('unchanged-scan-no-inference', async () => {
  const t = setup();
  const writer = fakeAdapter('writer');
  t.packet('Course/Week 1');
  saveAutonomy(t.store, t.root, { checkEvery: '30m', folders: [{ path: t.watched, includeExisting: true }] });
  const folder = loadAutonomy(t.store).folders[0];
  try {
    assert.equal((await scanFolder(t.store, t.root, folder, 'TEST')).queued, 1);
    for (let i = 0; i < 3; i++) assert.equal((await scanFolder(t.store, t.root, folder, 'TEST')).queued, 0);
    assert.equal(t.works().length, 1);
    assert.equal(writer.calls.length, 0);
    // A real change is a new requirement revision of the same project; the unstarted old one is dropped.
    writeFileSync(join(t.watched, 'Course', 'Week 1', 'assignment.md'), Buffer.concat([assignmentText, Buffer.from('\nUpdated: also compare costs.\n')]));
    assert.equal((await scanFolder(t.store, t.root, folder, 'TEST')).queued, 1);
    const [first, second] = t.works();
    assert.equal(first.project_id, second.project_id);
    assert.equal(first.state, 'CANCELLED');
    assert.equal(second.state, 'READY_TO_PREPARE');
  } finally {
    t.dispose();
  }
});

test('duplicate-enqueue-once', async () => {
  const t = setup();
  t.packet('Course/Essay');
  saveAutonomy(t.store, t.root, { checkEvery: '30m', folders: [{ path: t.watched, includeExisting: true }] });
  const service = serviceFor(t, []);
  try {
    for (let i = 0; i < 5; i++) service.checkNow();
    await until(() => !service.sources().checking && t.works().length > 0);
    service.checkNow();
    await until(() => !service.sources().checking);
    assert.equal(t.works().length, 1);
  } finally {
    await service.stop();
    t.dispose();
  }
});

test('scan-on-start-and-wake', async () => {
  const t = setup();
  saveAutonomy(t.store, t.root, { checkEvery: '1d', folders: [{ path: t.watched, includeExisting: true }] });
  let offset = 0;
  const service = serviceFor(t, [], { now: () => Date.now() + offset });
  const trigger = () => (t.store.db.prepare('SELECT trigger FROM source_scans').get() as { trigger: string } | undefined)?.trigger;
  try {
    await until(() => trigger() === 'START');
    // The computer sleeps for 2 hours: the next tick checks again.
    offset = 2 * 60 * 60_000;
    await until(() => trigger() === 'WAKE', 10_000);
    // A missing folder is reported, not crashed on.
    saveAutonomy(t.store, t.root, { checkEvery: '1d', folders: [{ path: join(t.base, 'gone'), includeExisting: true }] });
    service.checkNow();
    await until(() => service.sources().scans.some((scan) => (scan as { error: string | null }).error === 'FOLDER_NOT_FOUND'));
  } finally {
    await service.stop();
    t.dispose();
  }
});

test('heartbeat-timeout-fences-child', async () => {
  const t = setup();
  t.packet('Course/Stuck');
  saveAutonomy(t.store, t.root, { checkEvery: '30m', folders: [{ path: t.watched, includeExisting: true }] });
  // A provider that plans, then never answers (and never checkpoints) until it is stopped.
  const planner = fakeAdapter('stuck');
  const stuck: ProviderAdapter = {
    ...planner,
    send: (text, signal) =>
      text.startsWith('You are planning')
        ? planner.send(text, signal)
        : new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('WORKER_CANCELLED')))),
  };
  const service = serviceFor(t, [stuck], { heartbeatMs: 3_000 });
  try {
    await until(() => t.works().length === 1);
    const workId = t.works()[0].id;
    await until(() => service.activity().runningWorkId === workId);
    const firstAttempt = await (async () => {
      await until(() => t.store.getWork(workId)!.current_attempt_id !== null);
      return t.store.getWork(workId)!.current_attempt_id!;
    })();
    await until(() => (t.store.db.prepare("SELECT COUNT(*) AS n FROM events WHERE work_id=? AND payload LIKE '%HEARTBEAT_TIMEOUT%'").get(workId) as { n: number }).n >= 1, 20_000);
    // The stalled attempt is fenced: it is no longer the current one, so a late answer cannot publish.
    await until(() => t.store.getWork(workId)!.current_attempt_id !== firstAttempt);
    assert.equal((t.store.db.prepare('SELECT COUNT(*) AS n FROM artifacts WHERE work_id=?').get(workId) as { n: number }).n, 0);
  } finally {
    await service.stop();
    t.dispose();
  }
});
