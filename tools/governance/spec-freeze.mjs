// Owner-only specification freeze. See AGENTS.md "Frozen specifications".
//   node tools/governance/spec-freeze.mjs check     verify working tree against docs/SPEC_FREEZE.json
//   node tools/governance/spec-freeze.mjs staged    pre-commit: verify staged content; block manifest edits
//   node tools/governance/spec-freeze.mjs record    OWNER ONLY: rewrite the manifest from the working tree
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MANIFEST = 'docs/SPEC_FREEZE.json';
const FROZEN = ['AGENTS.md', 'docs/PRD.md', 'docs/SDD.md', 'docs/TDD.md', 'docs/DECISIONS.md'];

// Hash with LF line endings so Windows autocrlf checkouts match.
const hash = (buf) => createHash('sha256').update(buf.toString('utf8').replace(/\r\n/g, '\n')).digest('hex');
const git = (args) => execFileSync('git', args, { cwd: ROOT });
const loadManifest = (text) => JSON.parse(text).files;

function compare(expected, read) {
  const problems = [];
  for (const path of FROZEN) {
    if (!expected[path]) { problems.push(`${path}: missing from ${MANIFEST}`); continue; }
    let actual;
    try { actual = hash(read(path)); } catch { problems.push(`${path}: missing`); continue; }
    if (actual !== expected[path]) problems.push(`${path}: changed without owner approval`);
  }
  return problems;
}

function fail(problems) {
  console.error('Spec freeze violation (see AGENTS.md "Frozen specifications"):');
  for (const p of problems) console.error(`  - ${p}`);
  console.error('Restore the file, or write a proposal in docs/implementation/spec-change-requests/.');
  process.exit(1);
}

const mode = process.argv[2];
if (mode === 'check') {
  const problems = compare(loadManifest(readFileSync(join(ROOT, MANIFEST))), (p) => readFileSync(join(ROOT, p)));
  if (problems.length) fail(problems);
  console.log(`spec freeze: ${FROZEN.length} files match`);
} else if (mode === 'staged') {
  const staged = git(['diff', '--cached', '--name-only']).toString().split('\n');
  if (staged.includes(MANIFEST) && process.env.SPEC_CHANGE_APPROVED_BY_OWNER !== '1') {
    fail([`${MANIFEST}: staged; only the owner updates the manifest`]);
  }
  let manifest;
  try { manifest = git(['show', `:${MANIFEST}`]); } catch { process.exit(0); } // branch predates the freeze
  const problems = compare(loadManifest(manifest), (p) => git(['show', `:${p}`]));
  if (problems.length) fail(problems);
} else if (mode === 'record') {
  const files = Object.fromEntries(FROZEN.map((p) => [p, hash(readFileSync(join(ROOT, p)))]));
  writeFileSync(join(ROOT, MANIFEST), JSON.stringify({
    note: 'Owner-approved content hashes (sha256, LF-normalized) of frozen specifications. Owner-only; see AGENTS.md.',
    files,
  }, null, 2) + '\n');
  console.log(`recorded ${FROZEN.length} files in ${MANIFEST}`);
} else {
  console.error('usage: spec-freeze.mjs check | staged | record');
  process.exit(2);
}
