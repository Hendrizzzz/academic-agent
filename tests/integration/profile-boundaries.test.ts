import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { profileLocation, secureProfile } from '../../apps/agent/src/transport/profile.ts';
import { spawnSync } from 'node:child_process';
import { Store } from '../../apps/agent/src/store/database.ts';

function rootAcl(root: string) {
  const script = `[Console]::Out.Write([IO.Directory]::GetAccessControl([Console]::In.ReadToEnd()).Sddl)`;
  const r = spawnSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'),
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { input: root, encoding: 'utf8', windowsHide: true, timeout: 30000 });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

test('non-dedicated-directory-refusal-preserves-root-and-child-acls', () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-unrelated-'));
  const child = join(root, 'unrelated'); mkdirSync(child);
  writeFileSync(join(child, 'document.txt'), 'unrelated bytes');
  try {
    const before = rootAcl(root), childBefore = rootAcl(child);
    assert.throws(() => secureProfile(root), /PROFILE_PRIVACY_UNAVAILABLE/);
    assert.equal(rootAcl(root), before);
    assert.equal(rootAcl(child), childBefore);
    assert.equal(readFileSync(join(child, 'document.txt'), 'utf8'), 'unrelated bytes');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('profile-refuses-root-and-child-junctions-without-traversing-target', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'academic-profile-links-'));
  const outside = join(fixture, 'outside'), root = join(fixture, 'profile');
  mkdirSync(outside); mkdirSync(root);
  const sentinel = join(outside, 'sentinel');
  writeFileSync(sentinel, 'outside bytes');
  try {
    symlinkSync(outside, join(fixture, 'root-link'), 'junction');
    assert.throws(() => profileLocation(join(fixture, 'root-link')), /PROFILE_REPARSE_POINT/);
    secureProfile(root);
    symlinkSync(outside, join(root, 'child-link'), 'junction');
    assert.throws(() => secureProfile(root), /PROFILE_PRIVACY_UNAVAILABLE/);
    assert.equal(readFileSync(sentinel, 'utf8'), 'outside bytes');
  } finally { rmSync(fixture, { recursive: true, force: true }); }
});

test('already-private-pre-marker-store-reopens-without-acl-rewrite', () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-profile-legacy-'));
  try {
    secureProfile(root);
    const store = new Store(root, 'legacy-profile');
    store.createProject('preserved-project'); store.close();
    unlinkSync(join(root, '.academic-agent-profile'));
    const before = rootAcl(root);
    secureProfile(root);
    assert.equal(rootAcl(root), before);
    const reopened = new Store(root, 'legacy-profile');
    try { assert.equal(reopened.getProject('preserved-project')?.id, 'preserved-project'); }
    finally { reopened.close(); }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('owned-profile-can-reopen-beyond-10000-entries-without-rewriting-root-acl', { timeout: 90000 }, () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-profile-growth-'));
  try {
    secureProfile(root);
    const before = rootAcl(root);
    for (let i = 0; i < 10001; i++) writeFileSync(join(root, 'entry-' + i), '');
    secureProfile(root);
    assert.equal(rootAcl(root), before);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('legacy-marker-established-before-runtime-tree-with-existing-acls-preserved', () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-legacy-runtime-'));
  try {
    secureProfile(root);
    const store = new Store(root, 'legacy-runtime');
    store.createProject('retained-project');
    store.close();
    const marker = join(root, '.academic-agent-profile');
    unlinkSync(marker);
    const rootBefore = rootAcl(root);
    secureProfile(root);
    assert.equal(readFileSync(marker, 'utf8'), 'AcademicAgent profile v1\n');
    assert.equal(rootAcl(root), rootBefore);
    const runtime = join(root, 'opencode-runtime');
    mkdirSync(runtime);
    mkdirSync(join(runtime, 'data'));
    writeFileSync(join(runtime, 'data', 'inert-state'), 'synthetic runtime state');
    const runtimeBefore = rootAcl(runtime);
    secureProfile(root);
    assert.equal(rootAcl(root), rootBefore);
    assert.equal(rootAcl(runtime), runtimeBefore);
    const reopened = new Store(root, 'legacy-runtime');
    try { assert.equal(reopened.getProject('retained-project')?.id, 'retained-project'); }
    finally { reopened.close(); }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('failed-legacy-privacy-verification-never-establishes-marker', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'academic-legacy-refusal-'));
  const root = join(fixture, 'profile'), outside = join(fixture, 'outside');
  mkdirSync(root); mkdirSync(outside);
  try {
    secureProfile(root);
    new Store(root, 'legacy-refusal').close();
    const marker = join(root, '.academic-agent-profile');
    unlinkSync(marker);
    writeFileSync(join(outside, 'sentinel'), 'retained outside bytes');
    symlinkSync(outside, join(root, 'candidates'), 'junction');
    const before = rootAcl(root);
    assert.throws(() => secureProfile(root), /PROFILE_PRIVACY_UNAVAILABLE/);
    assert.equal(existsSync(marker), false);
    assert.equal(rootAcl(root), before);
    assert.equal(readFileSync(join(outside, 'sentinel'), 'utf8'), 'retained outside bytes');
  } finally { rmSync(fixture, { recursive: true, force: true }); }
});
