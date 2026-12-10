import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runWork } from '../../apps/agent/src/engine/jobs.ts';
import { generateDocx } from '../../apps/agent/src/artifacts/docx.ts';
import { saveAutonomy, loadAutonomy, scanFolder } from '../../apps/agent/src/sources/watched-folder.ts';
import { handleQuery } from '../../apps/agent/src/transport/queries.ts';
import { fakeAdapter, fixtureAnswer, fixtureProfile, settings } from '../fixtures/providers/fake.ts';

// M2-03. All AI here is SIMULATED; the material is the public synthetic fixture.

const sectionTitle = (prompt: string) => /Section title: "([^"]+)"/.exec(prompt)?.[1];
const studentFile = async (sentence: string) =>
  Buffer.from((await generateDocx({ title: 'My edited copy', markdown: `# My edited copy\n\n${sentence}\n` })).docx);

async function published(p: Awaited<ReturnType<typeof fixtureProfile>>) {
  const outcome = await runWork(p.deps([fakeAdapter('writer')], () => settings(['writer'])), p.workId);
  assert.equal(outcome.status, 'PUBLISHED');
  return p.store.latestArtifact(p.workId)!;
}

test('revision-uses-notes-and-your-edits', async () => {
  const p = await fixtureProfile();
  try {
    const first = await published(p);
    // The student opens the file in Word and rewrites part of it.
    const mine = await studentFile('This paragraph is my own rewrite of the opening.');
    writeFileSync(first.path, mine);
    assert.equal((handleQuery(p.store, p.root, { op: 'folio.get', workId: p.workId }) as { artifact: { editedByYou: boolean } }).artifact.editedByYou, true);
    const revise = p.store.requestRevision(p.workId, 'Make the comparison table shorter.');
    const writer = fakeAdapter('writer');
    const outcome = await runWork(p.deps([writer], () => settings(['writer'])), revise.id);
    assert.equal(outcome.status, 'PUBLISHED');
    const prompt = writer.calls.find(sectionTitle)!;
    assert.ok(prompt.includes('REVISION REQUESTED BY THE STUDENT (follow it): Make the comparison table shorter.'));
    assert.ok(prompt.includes('The student edited the previous version themself'));
    assert.ok(prompt.includes('This paragraph is my own rewrite of the opening.'));
    // No planning again: the assignment's plan is reused.
    assert.ok(!writer.calls.some((call) => call.startsWith('You are planning')));
    // The student's file is untouched; the revision is a new sibling version.
    assert.ok(readFileSync(first.path).equals(mine));
    assert.notEqual(p.store.latestArtifact(revise.id)!.id, first.id);
  } finally {
    p.dispose();
  }
});

test('human-save-before-publish-conflicts', async () => {
  const p = await fixtureProfile();
  try {
    const first = await published(p);
    const revise = p.store.requestRevision(p.workId, 'Tighten the conclusion.');
    // While the revision is being checked, the student saves new edits to the same file.
    const writer = fakeAdapter('writer');
    const edit = await studentFile('I changed the conclusion myself while it was revising.');
    const wrapped = { ...writer, send: async (text: string, signal: AbortSignal) => {
      const result = await writer.send(text, signal);
      if (text.startsWith('You are reviewing')) writeFileSync(first.path, edit);
      return result;
    } };
    const outcome = await runWork(p.deps([wrapped], () => settings(['writer'])), revise.id);
    assert.equal(outcome.status, 'PUBLISH_CONFLICT');
    if (outcome.status !== 'PUBLISH_CONFLICT') return;
    assert.equal(outcome.conflict.code, 'HUMAN_EDIT_DURING_RUN');
    // Never a silent overwrite: nothing published, the student's file kept, the candidate set aside.
    assert.equal(p.store.latestArtifact(revise.id), undefined);
    assert.ok(readFileSync(first.path).equals(edit));
    assert.equal(p.store.getWork(revise.id)!.state, 'RETRYING');
    assert.ok(readdirSync(join(p.root, 'workspaces', revise.id)).some((name) => name.startsWith('candidate-superseded-')));
    // The retry starts again from the student's latest file.
    const again = fakeAdapter('writer');
    assert.equal((await runWork(p.deps([again], () => settings(['writer'])), revise.id)).status, 'PUBLISHED');
    assert.ok(again.calls.find(sectionTitle)!.includes('I changed the conclusion myself while it was revising.'));
  } finally {
    p.dispose();
  }
});

test('takeover-fences-old-worker', async () => {
  const p = await fixtureProfile();
  try {
    let taken = false;
    const writer = fakeAdapter('writer', {
      answer(prompt, call) {
        // The student takes over in the middle of writing.
        if (sectionTitle(prompt) && call > 3 && !taken) {
          taken = true;
          p.store.takeOver(p.workId);
        }
        return fixtureAnswer(prompt);
      },
    });
    const outcome = await runWork(p.deps([writer], () => settings(['writer'])), p.workId);
    assert.notEqual(outcome.status, 'PUBLISHED');
    assert.equal(p.store.latestArtifact(p.workId), undefined);
    assert.equal(p.store.getWork(p.workId)!.state, 'PAUSED');
  } finally {
    p.dispose();
  }
});

test('teacher-change-invalidates', async () => {
  const p = await fixtureProfile();
  const fixture = new URL('../fixtures/assignments/report/', import.meta.url);
  const folder = join(p.root + '-watched', 'Course', 'Essay');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'assignment.md'), readFileSync(new URL('assignment.md', fixture)));
  for (const name of ['loc-pdfa.md', 'loc-text.md', 'nara-text.md']) writeFileSync(join(folder, name), readFileSync(new URL(`references/${name}`, fixture)));
  saveAutonomy(p.store, p.root, { checkEvery: '30m', folders: [{ path: p.root + '-watched', includeExisting: true }] });
  const watched = loadAutonomy(p.store).folders[0];
  const live = (adapter = fakeAdapter('writer')) => ({ ...p.deps([adapter], () => settings(['writer'])), source: undefined });
  const workOf = () =>
    p.store.db.prepare("SELECT work_id FROM source_observations WHERE relative_path='Course/Essay'").get() as { work_id: string };
  try {
    await scanFolder(p.store, p.root, watched, 'TEST');
    const oldWork = workOf().work_id;
    assert.equal((await runWork(live(), oldWork)).status, 'PUBLISHED');
    const oldArtifact = p.store.latestArtifact(oldWork)!;
    // The teacher posts a changed sheet.
    writeFileSync(join(folder, 'assignment.md'), Buffer.concat([readFileSync(new URL('assignment.md', fixture)), Buffer.from('\nChange: add a short conclusion.\n')]));
    await scanFolder(p.store, p.root, watched, 'TEST');
    const newWork = workOf().work_id;
    assert.notEqual(newWork, oldWork);
    const old = p.store.getWork(oldWork)!;
    assert.equal(old.state, 'STALE');
    assert.equal(old.reason, 'REQUIREMENTS_CHANGED');
    // The useful earlier draft is kept, with its file.
    assert.equal(p.store.latestArtifact(oldWork)!.id, oldArtifact.id);
    assert.ok(readFileSync(oldArtifact.path).length > 0);
    assert.equal(p.store.getWork(newWork)!.state, 'READY_TO_PREPARE');
    assert.equal(p.store.getWork(newWork)!.project_id, old.project_id);
  } finally {
    p.dispose();
  }
});
