import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
test('build-stages-self-contained-headless-engine-without-developer-tooling', { timeout: 120000 }, () => {
  const built = spawnSync(process.execPath, ['tools/runtime/stage-engine.mjs'], { cwd: root, encoding: 'utf8', timeout: 30000 });
  assert.equal(built.status, 0, built.stderr);
  const stage = resolve(root, 'dist/engine');
  const files = readdirSync(stage, { recursive: true, withFileTypes: true })
    .filter(e => e.isFile()).map(e => resolve(e.parentPath, e.name).slice(stage.length + 1).replaceAll('\\', '/')).sort();
  assert.deepEqual(files, [
    'apps/agent/src/main.ts', 'apps/agent/src/store/database.ts',
    'apps/agent/src/store/files.ts',
    'apps/agent/src/store/migrations/001-initial.sql', 'apps/agent/src/store/migrations/002-compatible-records.sql',
    'apps/agent/src/store/migrations/003-work-audit.sql', 'apps/agent/src/store/migrations/004-verification-reports.sql',
    'apps/agent/src/store/migrations/005-revision-requests.sql',
    'apps/agent/src/store/migrations/007-inbox.sql', 'apps/agent/src/sources/import-inbox.ts', 'apps/agent/src/engine/scheduler.ts',
    'apps/agent/src/store/migrations/006-local-intake.sql', 'apps/agent/src/transport/intake.ts', 'packages/contracts/src/intake.ts',
    'apps/agent/src/transport/handshake.ts', 'apps/agent/src/transport/pipe-server.ts', 'apps/agent/src/transport/profile.ts', 'apps/agent/src/transport/queries.ts',
    'engine.cmd', 'manifest.json', 'package.json', 'packages/contracts/src/index.ts',
    'packages/contracts/src/records.ts', 'packages/contracts/src/states.ts', 'runtime/node.exe',
  ].sort());
  const manifest = JSON.parse(readFileSync(resolve(stage, 'manifest.json'), 'utf8'));
  assert.equal(manifest.distribution, 'DEVELOPMENT_HOST_COPY');
  assert.equal(manifest.nodeVersion, '24.19.0');
  assert.equal(manifest.productionProvenanceVerified, false);
  assert.equal(manifest.runtimeSha256, createHash('sha256').update(readFileSync(process.execPath)).digest('hex'));
  assert.equal(existsSync(resolve(stage, 'node_modules')), false);
  const env: NodeJS.ProcessEnv = { ...process.env, ACADEMIC_AGENT_TEST_STAGE_ROOT: stage };
  // Node suppresses nested test discovery when this runner-private flag is inherited.
  delete env.NODE_TEST_CONTEXT;
  const smoke = spawnSync(process.execPath, ['--test', 'tests/integration/engine-ipc.test.ts'], {
    cwd: root, env, encoding: 'utf8', timeout: 60000,
  });
  assert.equal(smoke.status, 0, smoke.stdout + smoke.stderr);
  assert.match(smoke.stdout, /headless-persist-reopen-and-reject-old-attempt/);
  assert.match(smoke.stdout, /large imports cross authenticated frames/);
  assert.match(smoke.stdout, /tests 20\b/);
});
