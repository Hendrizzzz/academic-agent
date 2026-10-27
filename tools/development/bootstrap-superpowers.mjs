#!/usr/bin/env node
// Official obra/superpowers, developer harness only. Never use for student workers.
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const RELATIVE_VENDOR = 'tools/development/obra-superpowers';
const VENDOR = path.join(ROOT, RELATIVE_VENDOR);
const SKILLS = path.join(ROOT, '.agents/skills');
const UPSTREAM = 'https://github.com/obra/superpowers.git';
function command(name, args, extra = {}) {
  const result = spawnSync(name, args, { cwd: ROOT, encoding: 'utf8', ...extra });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(name + ' failed (exit ' + result.status + '): ' + (result.stderr || ''));
  return (result.stdout || '').trim();
}
function isLink(file) {
  try { return lstatSync(file).isSymbolicLink(); }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}
export function listOfficialSkills(vendor = VENDOR) {
  const dir = path.join(vendor, 'skills');
  if (!existsSync(path.join(dir, 'using-superpowers/SKILL.md')))
    throw new Error('Official upstream submodule not initialized: ' + dir);
  const skills = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(path.join(dir, entry.name, 'SKILL.md')))
    .map((entry) => entry.name).sort();
  if (skills.includes('academic-agent-development'))
    throw new Error('Upstream conflicts with the project development skill.');
  return skills;
}
export function linkOfficialSkills(vendor = VENDOR, projectSkills = SKILLS) {
  const entries = listOfficialSkills(vendor).map((name) => ({
    name, from: path.join(vendor, 'skills', name), to: path.join(projectSkills, name),
  }));
  // Check every target before changing any links. Never overwrite user-authored skills.
  for (const entry of entries) {
    if (!existsSync(entry.to) && !isLink(entry.to)) continue;
    if (!isLink(entry.to) || realpathSync(entry.to) !== realpathSync(entry.from))
      throw new Error('Refusing to replace existing skill: ' + entry.to);
  }
  mkdirSync(projectSkills, { recursive: true });
  for (const entry of entries) {
    if (!isLink(entry.to))
      symlinkSync(entry.from, entry.to, process.platform === 'win32' ? 'junction' : 'dir');
    if (!readFileSync(path.join(entry.to, 'SKILL.md'), 'utf8').includes('name:'))
      throw new Error('Unreadable linked skill: ' + entry.name);
  }
  return entries.map((entry) => entry.name);
}
export function checkLinkedSkills(vendor = VENDOR, projectSkills = SKILLS) {
  const names = listOfficialSkills(vendor);
  for (const name of names) {
    const to = path.join(projectSkills, name);
    if (!isLink(to) || realpathSync(to) !== realpathSync(path.join(vendor, 'skills', name)))
      throw new Error('Missing or mismatched skill link: ' + to);
  }
  return names;
}
export function openCodeConfig(version, commit) {
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('Expected pinned upstream commit SHA.');
  const m = /(?:^|\D)(\d+)\.(\d+)\.(\d+)/.exec(version);
  if (!m) throw new Error('Unrecognized OpenCode version: ' + version);
  const [major, minor, patch] = m.slice(1).map(Number);
  const spec = 'superpowers@git+' + UPSTREAM + '#' + commit;
  if (major === 1) return { plugin: [spec] };
  if (major === 2 && (minor > 0 || patch >= 4)) return { plugins: [spec] };
  throw new Error('OpenCode V2 requires 2.0.4 or later: ' + version);
}
function initVendor() {
  command('git', ['submodule', 'update', '--init', '--', RELATIVE_VENDOR]);
  const commit = command('git', ['-C', VENDOR, 'rev-parse', 'HEAD']);
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('Invalid submodule revision.');
  return commit;
}
function launchDevOpenCode(commit, args) {
  const version = command('opencode', ['--version']);
  const config = openCodeConfig(version, commit);
  const tmp = mkdtempSync(path.join(tmpdir(), 'academic-agent-superpowers-dev-'));
  try {
    const file = path.join(tmp, 'opencode.json');
    writeFileSync(file, JSON.stringify(config, null, 2) + '\n');
    console.log('Launching developer OpenCode with pinned official Superpowers: ' + version);
    // Do not transfer this process environment to Academic Agent's runtime.
    command('opencode', args, { stdio: 'inherit',
      env: { ...process.env, OPENCODE_CONFIG: file } });
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
function main() {
  const [mode, ...args] = process.argv.slice(2);
  if (!['install', 'check', 'opencode'].includes(mode)) {
    console.log('Usage: node tools/development/bootstrap-superpowers.mjs install|check|opencode [args]');
    process.exitCode = 2; return;
  }
  if (mode === 'check') {
    console.log('Checked ' + checkLinkedSkills().length + ' developer skill links.');
    console.log('Also verify the coding harness actually loads using-superpowers.');
    return;
  }
  const commit = initVendor();
  console.log('Linked ' + linkOfficialSkills().length + ' official skills at ' + commit);
  if (mode === 'opencode') launchDevOpenCode(commit, args);
  else console.log('Restart your developer coding harness and load using-superpowers.');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
