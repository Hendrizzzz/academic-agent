import { createHash, randomUUID } from 'node:crypto';
import type { Store } from '../../store/database.ts';
import { createClassroomSourceAdapter } from './adapter.ts';
import type { ClassroomReadFetch } from './types.ts';

const digest = (value: string) => createHash('sha256').update(value).digest('hex');

// Only trusted account setup may supply the account and read capability. Never
// accept a scan, account, endpoint or fetch function from a renderer.
export async function syncClassroom(store: Store, expected: string, fetch: ClassroomReadFetch) {
  if (!expected.trim()) throw new Error('IDENTITY_UNVERIFIED');
  const accountKey = digest(expected);
  const checkAccount = () => {
    const row = store.db.prepare('SELECT account_key, scanned_at FROM school_scans WHERE profile_id=?').get(store.profileId);
    if (row && row.account_key !== accountKey) throw new Error('ACCOUNT_MISMATCH');
    return row;
  };
  const prior = checkAccount();
  const scan = await createClassroomSourceAdapter({ fetch, expectedAccount: { id: expected } }).scan();
  if (scan.status === 'BLOCKED') throw new Error(scan.reason);
  if (!scan.account || scan.account.accountId !== expected) throw new Error('ACCOUNT_MISMATCH');
  return store.transaction(() => {
    if (prior?.scanned_at !== checkAccount()?.scanned_at) throw new Error('STALE_SCAN');
    let added = 0;
    const courses = new Map(scan.courses.map(c => [c.id, c.name]));
    const items = new Map(scan.courseWork.map(item => [item.provenance.contentSha256, item]));
    const seen = new Set<string>();
    for (const entry of scan.observations) {
      const { identity, snapshot } = entry.observation;
      if (identity.kind !== 'native' || identity.verifiedAccountId !== expected ||
          digest(entry.snapshotJson) !== snapshot.sha256) throw new Error('INVALID_OBSERVATION');
      const key = digest(JSON.stringify([expected, identity.courseId, identity.surface, identity.nativeId]));
      if (seen.has(key)) throw new Error('DUPLICATE_SOURCE');
      seen.add(key);
      const saved = store.db.prepare('SELECT observation_id FROM school_snapshots WHERE profile_id=? AND identity_key=? AND digest=?')
        .get(store.profileId, key, snapshot.sha256);
      let observationId: string;
      if (saved) observationId = String(saved.observation_id);
      else {
        observationId = store.ingestObservation({ ...entry.observation,
          snapshot: { ...snapshot, path: 'sqlite:school_snapshots/' + key + '/' + snapshot.sha256 } }).id;
        store.db.prepare('INSERT INTO school_snapshots VALUES(?,?,?,?,?)')
          .run(store.profileId, key, snapshot.sha256, observationId, entry.snapshotJson);
      }
      // Stream posts are evidence, not automatically separate assignments.
      if (entry.surface !== 'course_work') continue;
      const item = items.get(snapshot.sha256);
      if (!item || item.courseId !== entry.courseId || !courses.has(item.courseId)) throw new Error('COURSE_MISMATCH');
      if (item.state !== 'PUBLISHED') continue;
      const previous = store.db.prepare('SELECT * FROM school_work WHERE profile_id=? AND identity_key=? ORDER BY rowid DESC LIMIT 1')
        .get(store.profileId, key);
      if (previous?.digest === snapshot.sha256) continue;
      const earlier = previous && store.getWork(String(previous.work_id));
      const project = earlier?.project_id ?? randomUUID();
      if (!earlier) store.createProject(project);
      else for (const sibling of store.todayRows()) {
        if (sibling.requirement_revision_id === earlier.requirement_revision_id &&
            !['CANCELLED','STALE'].includes(sibling.state)) store.supersede(sibling.id);
      }
      const revision = randomUUID();
      const { instant, dateOnly, timeZone } = item.due;
      store.createRevision(project, revision, {
        origin: 'formal', observationIds: [observationId], sourceSpans: [{ observationId }],
        criteria: [], due: { instant, dateOnly, timeZone }, confidence: null,
        conflicts: item.due.malformed ? ['Due date could not be read'] : [],
        policyRequirements: [], humanRequirements: [],
      });
      const work = store.enqueueWork(project, revision);
      const gaps = 'Comments, attachments and rubrics have not been checked.' +
        (scan.apiCoverageComplete ? '' : ' Some Classroom lists are incomplete.');
      store.db.prepare('INSERT INTO school_work VALUES(?,?,?,?,?,?,?,?,?)').run(store.profileId, key,
        snapshot.sha256, revision, work.id, courses.get(item.courseId)!, item.title, item.description ?? '', gaps);
      store.waitForSource(work.id);
      if (earlier && ['PAUSED','CANCELLED'].includes(earlier.state)) store.pauseImported(work.id);
      added++;
    }
    const coverage = scan.coverage.map(({ surface, courseId, status, reason }) => ({ surface, courseId, status, reason }));
    store.db.prepare('INSERT OR REPLACE INTO school_scans VALUES(?,?,?,?)')
      .run(store.profileId, accountKey, scan.scannedAt, JSON.stringify(coverage));
    return { added, coverage, complete: scan.fullSourceCoverageComplete };
  });
}
