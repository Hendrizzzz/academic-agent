import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { listOfficialSkills, linkOfficialSkills, checkLinkedSkills, openCodeConfig } from '../tools/development/bootstrap-superpowers.mjs';
const cleanup = [];
afterEach(() => { for (const dir of cleanup.splice(0)) rmSync(dir, { recursive: true, force: true }); });
function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'aa-superpowers-'));
  cleanup.push(root);
  const vendor = path.join(root, 'vendor'), project = path.join(root, '.agents/skills');
  for (const name of ['using-superpowers', 'systematic-debugging']) {
    const folder = path.join(vendor, 'skills', name);
    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, 'SKILL.md'), '---\nname: ' + name + '\ndescription: Fixture\n---\n');
  }
  mkdirSync(project, { recursive: true });
  return { vendor, project };
}
test('official skill entrypoints are linked and readable; installation is idempotent', () => {
  const { vendor, project } = fixture();
  assert.deepEqual(listOfficialSkills(vendor), ['systematic-debugging', 'using-superpowers']);
  assert.equal(linkOfficialSkills(vendor, project).length, 2);
  assert.equal(linkOfficialSkills(vendor, project).length, 2);
  assert.equal(checkLinkedSkills(vendor, project).length, 2);
  assert.match(readFileSync(path.join(project, 'using-superpowers/SKILL.md'), 'utf8'), /using-superpowers/);
});
test('conflicting local skills are never overwritten or partly installed', () => {
  const { vendor, project } = fixture();
  mkdirSync(path.join(project, 'using-superpowers'));
  assert.throws(() => linkOfficialSkills(vendor, project), /Refusing to replace/);
  assert.equal(existsSync(path.join(project, 'systematic-debugging')), false);
});
test('missing and wrong links fail verification', () => {
  const { vendor, project } = fixture();
  assert.throws(() => checkLinkedSkills(vendor, project), /Missing or mismatched/);
  symlinkSync(path.join(vendor, 'skills/using-superpowers'), path.join(project, 'systematic-debugging'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => checkLinkedSkills(vendor, project), /Missing or mismatched/);
});
test('official plugin specification selects correct OpenCode V1 and V2 keys', () => {
  const sha = 'a'.repeat(40);
  const spec = 'superpowers@git+https://github.com/obra/superpowers.git#' + sha;
  assert.deepEqual(openCodeConfig('opencode 1.4.3', sha), { plugin: [spec] });
  assert.deepEqual(openCodeConfig('2.0.4', sha), { plugins: [spec] });
  assert.throws(() => openCodeConfig('2.0.3', sha), /requires 2.0.4/);
  assert.throws(() => openCodeConfig('2.0.4', 'main'), /pinned/);
});
