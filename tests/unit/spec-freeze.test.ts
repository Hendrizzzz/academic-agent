import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));

test('frozen specifications match the owner-approved manifest', () => {
  // Throws with the violation list when PRD/SDD/TDD/DECISIONS/AGENTS.md differ.
  const out = execFileSync(process.execPath, ['tools/governance/spec-freeze.mjs', 'check'], {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
  assert.match(out, /spec freeze: 5 files match/);
});
