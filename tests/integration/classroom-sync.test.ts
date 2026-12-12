import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../../apps/agent/src/store/database.ts';
import { syncClassroom } from '../../apps/agent/src/sources/classroom/sync.ts';
import { handleQuery } from '../../apps/agent/src/transport/queries.ts';
import type { ClassroomReadFetch } from '../../apps/agent/src/sources/classroom/types.ts';

test('verified Classroom source preserves native identity, partial coverage and revision history across restart', async t => {
  const root = mkdtempSync(join(tmpdir(), 'academic-school-'));
  let db = new Store(root, 'local');
  t.after(() => { db.close(); rmSync(root, { recursive: true, force: true }); });
  let description = 'Create a table of landforms.';
  let account = 'student';
  const fetch: ClassroomReadFetch = async req => {
    assert.equal(req.method, 'GET');
    const path = new URL(req.url).pathname;
    const data = path.endsWith('/userProfiles/me') ? { id: account }
      : path.endsWith('/courses') ? { courses: [{ id: 'c1', name: 'Geography', courseState: 'ACTIVE' }] }
      : path.endsWith('/courseWork') ? { courseWork: [{ id: 'a1', courseId: 'c1', title: 'Landforms',
        description, state: 'PUBLISHED', dueDate: { year: 2027, month: 3, day: 1 } }] }
      : path.endsWith('/announcements') ? { announcements: [{ id: 'p1', courseId: 'c1', text: 'Check the instructions.' }] }
      : {};
    return { status: 200, body: JSON.stringify(data) };
  };
  const sync = () => syncClassroom(db, 'student', fetch);
  assert.equal((await sync()).added, 1);
  const row = db.todayRows()[0];
  assert.equal(row.state, 'WAITING_SOURCE');
  assert.throws(() => db.beginAttempt(row.id), /INVALID_TRANSITION/);
  const view = handleQuery(db, root, { op: 'folio.get', workId: row.id }) as any;
  assert.equal(view.work.title, 'Landforms');
  assert.equal(view.work.course, 'Geography');
  assert.equal(view.work.due, '2027-03-01');
  assert.equal(view.assignment.instructions, description);
  assert.equal(view.assignment.source, 'Google Classroom');
  assert.match(view.assignment.coverage, /attachments/i);
  db.close();
  db = new Store(root, 'local');
  assert.equal((await sync()).added, 0);
  assert.equal(db.todayRows().length, 1);
  description = 'Compare three landforms.';
  assert.equal((await sync()).added, 1);
  assert.equal(db.getWork(row.id)?.state, 'STALE');
  assert.equal(db.todayRows()[1].project_id, row.project_id);
  account = 'other';
  description = 'Should never appear';
  await assert.rejects(sync(), /ACCOUNT_MISMATCH/);
  assert.equal(db.todayRows().length, 2);
  assert.equal(db.db.prepare('SELECT count(*) AS n FROM school_snapshots').get()?.n, 4);
});
