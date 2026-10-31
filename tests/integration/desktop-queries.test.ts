import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { Store } from '../../apps/agent/src/store/database.ts';
import { profileLocation, secureProfile } from '../../apps/agent/src/transport/profile.ts';
import { prepareArtifact } from '../../apps/agent/src/artifacts/pipeline.ts';
import { discoverRenderer } from '../../apps/agent/src/artifacts/render.ts';
import { handleQuery } from '../../apps/agent/src/transport/queries.ts';
import { EngineClient } from '../../apps/desktop/electron/engine-client.ts';
import { packetFixture, references } from '../fixtures/opencode/candidate-packet.ts';
import { frozen, supportedReviews } from '../fixtures/artifacts/verification.ts';

// A real persisted artifact: mock section worker text (synthetic fixture), real LibreOffice
// render, real page images, production store/verifier/publisher. Queried both directly and
// through the engine process the desktop attaches to.

let renderer: ReturnType<typeof discoverRenderer> | undefined;
try {
  renderer = discoverRenderer();
} catch {
  renderer = undefined;
}
const needsRenderer = renderer ? {} : { skip: 'RENDERER_UNAVAILABLE: LibreOffice not detected' };

async function seeded() {
  const root = mkdtempSync(join(tmpdir(), 'academic-desktop-'));
  const location = profileLocation(root);
  secureProfile(location.root);
  const store = new Store(location.root, location.profileId);
  store.createProject('project');
  store.createRevision('project', 'synthetic-report-v1');
  const work = store.enqueueWork('project', 'synthetic-report-v1');
  const f = packetFixture(work.id);
  const answers = new Map<string, string>(f.sections.map((section: any) => [section.id, section.markdown]));
  const outcome = await prepareArtifact({
    store,
    profileRoot: f.root,
    workId: work.id,
    route: f.route,
    recheckRoute: () => f.route,
    packet: f.packet,
    packetSource: 'SANITIZED_FIXTURE',
    plan: { requirementRevisionId: 'synthetic-report-v1', outline: f.outline },
    worker: { generateSection: async (request) => ({ markdown: answers.get(request.sectionId)!, references }) },
    title: 'Format comparison',
    criteria: frozen,
    wordBand: { min: 900, max: 1100 },
    requiredTables: [{ sectionId: 'comparison', minBodyRows: 3 }],
    reviewer: async () => supportedReviews(),
    renderDirectory: join(root, 'render-scratch'),
  });
  assert.equal(outcome.status, 'PUBLISHED');
  if (outcome.status !== 'PUBLISHED') throw new Error('seed failed');
  return {
    root: location.root,
    work,
    store,
    outcome,
    f,
    cleanup() {
      store.close();
      rmSync(root, { recursive: true, force: true });
      f.dispose();
    },
  };
}

test('real-persisted-queries-resolve-the-published-artifact-and-its-render', needsRenderer, async () => {
  const s = await seeded();
  try {
    assert.equal(s.outcome.artifact.readiness, 'PREPARED_PRIVATE');
    assert.ok(s.outcome.previews && s.outcome.previews.pages.length >= 2);
    const today = handleQuery(s.store, s.root, { op: 'today.list' }) as { items: any[] };
    assert.equal(today.items.length, 1);
    assert.equal(today.items[0].state, 'PREPARED_PRIVATE');
    assert.equal(today.items[0].artifact.sha256, s.outcome.artifact.sha256);
    const folio = handleQuery(s.store, s.root, { op: 'folio.get', workId: s.work.id }) as any;
    assert.equal(folio.artifact.artifactId, s.outcome.artifact.artifactId);
    assert.equal(folio.artifact.readiness, 'PREPARED_PRIVATE');
    assert.equal(folio.artifact.report.mandatory, 'PASS');
    assert.equal(folio.artifact.report.visual.status, 'UNKNOWN');
    assert.equal(folio.artifact.previewPages, s.outcome.previews!.pages.length);
    assert.ok(folio.artifact.report.criteria.every((criterion: any) => criterion.status === 'PASS'));
    // The preview bytes are the genuine PNG written for THIS artifact version and hash-checked.
    const page = handleQuery(s.store, s.root, { op: 'artifact.preview', artifactId: s.outcome.artifact.artifactId, page: 1 }) as any;
    const png = Buffer.from(page.base64, 'base64');
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(createHash('sha256').update(png).digest('hex'), s.outcome.previews!.pages[0].sha256);
    assert.equal(page.sourceSha256, s.outcome.artifact.sha256);
    assert.throws(() => handleQuery(s.store, s.root, { op: 'artifact.preview', artifactId: s.outcome.artifact.artifactId, page: 99 }), /PREVIEW_UNAVAILABLE/);
    // A tampered page image is refused, never shown as the render.
    writeFileSync(join(s.root, 'previews', s.outcome.artifact.artifactId, 'page-1.png'), Buffer.from('tampered'));
    assert.throws(() => handleQuery(s.store, s.root, { op: 'artifact.preview', artifactId: s.outcome.artifact.artifactId, page: 1 }), /PREVIEW_UNAVAILABLE/);
    // Location resolves from the store record; the bytes at that path are the published hash.
    const location = handleQuery(s.store, s.root, { op: 'artifact.location', artifactId: s.outcome.artifact.artifactId }) as any;
    assert.equal(createHash('sha256').update(readFileSync(location.path)).digest('hex'), s.outcome.artifact.sha256);
  } finally {
    s.cleanup();
  }
});

test('commands-are-version-guarded-and-revision-creates-a-sibling-order', needsRenderer, async () => {
  const s = await seeded();
  try {
    const row = (handleQuery(s.store, s.root, { op: 'today.list' }) as { items: any[] }).items[0];
    // Review is optional: the prepared work is not waiting on any approval.
    assert.equal(row.state, 'PREPARED_PRIVATE');
    assert.equal(row.nextAction, 'REVIEW_OR_SUBMIT_PER_POLICY');
    // A stale expected version is refused and changes nothing.
    assert.throws(
      () => handleQuery(s.store, s.root, { op: 'work.requestRevision', workId: s.work.id, expectedRecordVersion: row.recordVersion - 1, notes: 'Tighten.' }),
      /STALE_COMMAND/,
    );
    assert.equal((handleQuery(s.store, s.root, { op: 'today.list' }) as { items: any[] }).items.length, 1);
    const created = handleQuery(s.store, s.root, {
      op: 'work.requestRevision',
      workId: s.work.id,
      expectedRecordVersion: row.recordVersion,
      notes: 'Shorten the introduction and keep the table.',
    }) as any;
    assert.equal(created.state, 'READY_TO_PREPARE');
    const items = (handleQuery(s.store, s.root, { op: 'today.list' }) as { items: any[] }).items;
    assert.equal(items.length, 2);
    const sibling = handleQuery(s.store, s.root, { op: 'folio.get', workId: created.workId }) as any;
    assert.equal(sibling.revision.notes, 'Shorten the introduction and keep the table.');
    assert.equal(sibling.revision.parent_artifact_id, s.outcome.artifact.artifactId);
    assert.equal(sibling.revision.source_work_id, s.work.id);
    // The original prepared artifact is untouched and still resolvable.
    const original = handleQuery(s.store, s.root, { op: 'folio.get', workId: s.work.id }) as any;
    assert.equal(original.artifact.artifactId, s.outcome.artifact.artifactId);
    assert.equal(original.work.state, 'PREPARED_PRIVATE');
  } finally {
    s.cleanup();
  }
});

test('window-close-engine-continues', needsRenderer, async () => {
  const s = await seeded();
  const main = fileURLToPath(new URL('../../apps/agent/src/main.ts', import.meta.url));
  s.store.close();
  const child = spawn(process.execPath, [main, '--profile-root', s.root], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let output = '';
  child.stdout.on('data', (chunk) => (output += String(chunk)));
  const exited = once(child, 'exit');
  try {
    for (let i = 0; i < 200 && !output.includes('"ready"'); i++) await new Promise((resolve) => setTimeout(resolve, 50));
    assert.match(output, /"ready"/);
    // First "window": attach, read the persisted artifact, then close (the window goes away).
    const first = await EngineClient.attach(s.root);
    const today = (await first.request({ op: 'today.list' })) as { items: any[] };
    assert.equal(today.items[0].state, 'PREPARED_PRIVATE');
    const hash = today.items[0].artifact.sha256;
    first.close();
    await new Promise((resolve) => setTimeout(resolve, 400));
    // The engine kept running and a second window sees the same artifact hash and real preview.
    assert.equal(child.exitCode, null);
    const second = await EngineClient.attach(s.root);
    const again = (await second.request({ op: 'today.list' })) as { items: any[] };
    assert.equal(again.items[0].artifact.sha256, hash);
    const preview = (await second.request({ op: 'artifact.preview', artifactId: again.items[0].artifact.artifactId, page: 1 })) as any;
    assert.equal(Buffer.from(preview.base64, 'base64').subarray(1, 4).toString(), 'PNG');
    assert.equal(second.pid, child.pid);
    second.close();
  } finally {
    child.kill();
    await exited;
    s.cleanup();
  }
});
