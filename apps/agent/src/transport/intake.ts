import { createHash, randomUUID } from 'node:crypto';
import type { Store } from '../store/database.ts';
import { assignmentInput, preferences, type SavedPreferences } from '../../../../packages/contracts/src/intake.ts';

export function getSettings(store: Store): SavedPreferences {
  const row = store.db.prepare('SELECT * FROM preferences WHERE profile_id=?').get(store.profileId);
  if (!row) return { providers: [], writer: '', reviewer: '', intervalMinutes: 30, aiAllowed: false, version: 0, confirmedAt: null };
  return { ...preferences(JSON.parse(String(row.payload))), version: Number(row.version),
    confirmedAt: row.confirmed_at === null ? null : String(row.confirmed_at) };
}

export function saveSettings(store: Store, value: unknown, version: unknown) {
  const input = preferences(value);
  return store.transaction(() => {
    const current = getSettings(store);
    if (current.version !== version) throw new Error('STALE_COMMAND');
    const confirmed = input.aiAllowed ? current.confirmedAt ?? new Date().toISOString() : null;
    store.db.prepare(`INSERT INTO preferences(profile_id, version, confirmed_at, payload) VALUES (?, ?, ?, ?)
      ON CONFLICT(profile_id) DO UPDATE SET version=excluded.version, confirmed_at=excluded.confirmed_at, payload=excluded.payload`)
      .run(store.profileId, current.version + 1, confirmed, JSON.stringify(input));
    return getSettings(store);
  });
}

const hash = (text: string) => createHash('sha256').update(text).digest('hex');
export function localAssignment(store: Store, revision: string) {
  const row = store.db.prepare('SELECT digest, snapshot FROM local_assignments WHERE profile_id=? AND revision_id=?')
    .get(store.profileId, revision);
  if (!row) return null;
  const snapshot = String(row.snapshot);
  if (hash(snapshot) !== row.digest) throw new Error('INVALID_SNAPSHOT');
  return assignmentInput(JSON.parse(snapshot));
}

export function importAssignment(store: Store, value: unknown) {
  const brief = assignmentInput(value);
  const snapshot = JSON.stringify(brief);
  const digest = hash(snapshot);
  return store.transaction(() => {
    const prior = store.db.prepare('SELECT work_id FROM local_assignments WHERE digest=? AND profile_id=?')
      .get(digest, store.profileId);
    if (prior) return { workId: String(prior.work_id), duplicate: true };
    const project = randomUUID();
    const revision = randomUUID();
    const observation = store.ingestObservation({
      identity: { kind: 'import', importId: digest, originLabel: brief.title },
      url: null, snapshot: { path: 'sqlite:local_assignments/' + digest, sha256: digest },
      observedAt: new Date().toISOString(), permission: 'LOCAL_ONLY', freshness: 'current',
      pagination: { complete: true }, coverage: ['instructions', ...(brief.rubric ? ['rubric'] : [])], parentIds: [],
    });
    store.createProject(project);
    store.createRevision(project, revision, {
      origin: 'formal', observationIds: [observation.id], sourceSpans: [{ observationId: observation.id }],
      criteria: brief.rubric ? [brief.rubric] : [], due: { instant: null, dateOnly: brief.due || null, timeZone: null },
      confidence: null, conflicts: [], policyRequirements: [], humanRequirements: [],
    });
    const work = store.enqueueWork(project, revision);
    store.db.prepare('INSERT INTO local_assignments(digest,revision_id,work_id,profile_id,snapshot) VALUES (?,?,?,?,?)')
      .run(digest, revision, work.id, store.profileId, snapshot);
    store.waitForProvider(work.id);
    return { workId: work.id, duplicate: false };
  });
}
