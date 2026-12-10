import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../../../apps/agent/src/store/database.ts';
import { profileLocation, secureProfile } from '../../../apps/agent/src/transport/profile.ts';
import { prepareArtifact } from '../../../apps/agent/src/artifacts/pipeline.ts';
import { discoverRenderer } from '../../../apps/agent/src/artifacts/render.ts';
import { packetFixture, references } from '../opencode/candidate-packet.ts';
import { frozen, supportedReviews } from '../artifacts/verification.ts';

// Seeds a private profile with a REAL persisted artifact: mock section-worker text (synthetic
// fixture), real LibreOffice render, real page images, production store/verifier/publisher.
let renderer: ReturnType<typeof discoverRenderer> | undefined;
try {
  renderer = discoverRenderer();
} catch {
  renderer = undefined;
}
export const needsRenderer = renderer ? {} : { skip: 'RENDERER_UNAVAILABLE: LibreOffice not detected' };

export async function seeded() {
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
  // How the student added it: name, course and due date (sample data, three days out).
  const due = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  store.db
    .prepare('INSERT INTO assignments(revision_id,project_id,profile_id,title,course,due,material,documents,plan,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .run('synthetic-report-v1', 'project', location.profileId, 'Plain text or PDF? A format comparison', 'Information Studies 210', due, 'SYNTHETIC_PUBLIC', '[]', null, new Date().toISOString());
  return {
    root: location.root,
    work,
    store,
    outcome,
    f,
    cleanup() {
      store.close();
      // The engine may still be releasing its private profile; retry briefly, then leave the temp dir.
      for (let attempt = 0; attempt < 8; attempt++) {
        try {
          rmSync(root, { recursive: true, force: true });
          break;
        } catch {
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400);
        }
      }
      // A just-killed window may still hold its preferences folder; best effort, like the profile above.
      for (let attempt = 0; attempt < 8; attempt++) {
        try {
          rmSync(`${location.root}-window`, { recursive: true, force: true });
          break;
        } catch {
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400);
        }
      }
      f.dispose();
    },
  };
}
