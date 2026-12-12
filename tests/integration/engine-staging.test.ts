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
    'apps/agent/src/store/migrations/008-school.sql', 'apps/agent/src/store/migrations/007-inbox.sql',
    ...['adapter', 'http', 'index', 'normalize', 'sync', 'types'].map(name => 'apps/agent/src/sources/classroom/' + name + '.ts'), 'apps/agent/src/sources/import-inbox.ts', 'apps/agent/src/engine/scheduler.ts',
    'apps/agent/src/store/migrations/006-local-intake.sql', 'apps/agent/src/transport/intake.ts', 'packages/contracts/src/intake.ts',
    'apps/agent/src/transport/handshake.ts', 'apps/agent/src/transport/pipe-server.ts', 'apps/agent/src/transport/profile.ts', 'apps/agent/src/transport/queries.ts',
    'apps/agent/src/engine/preparation.ts', 'packages/contracts/schemas/progress.schema.json',
    'packages/contracts/schemas/references.schema.json',
    ...['pdf.mjs', 'pdf.worker.mjs', 'pdfjs-LICENSE', 'canvas/package.json', 'canvas/LICENSE',
      'canvas/index.js', 'canvas/geometry.js', 'canvas/js-binding.js', 'canvas/load-image.js',
      'canvas/skia.win32-x64-msvc.node', 'canvas/icudtl.dat'].map(file => 'apps/agent/src/engine/vendor/' + file),
    'engine.cmd', 'manifest.json', 'package.json', 'packages/contracts/src/index.ts',
    'packages/contracts/src/records.ts', 'packages/contracts/src/states.ts', 'runtime/node.exe',
  ].sort());
  const manifest = JSON.parse(readFileSync(resolve(stage, 'manifest.json'), 'utf8'));
  assert.equal(manifest.distribution, 'DEVELOPMENT_HOST_COPY');
  assert.equal(manifest.nodeVersion, '24.19.0');
  assert.equal(manifest.productionProvenanceVerified, false);
  assert.equal(manifest.runtimeSha256, createHash('sha256').update(readFileSync(process.execPath)).digest('hex'));
  assert.equal(existsSync(resolve(stage, 'node_modules')), false);
  const dependencies = spawnSync(resolve(stage, 'runtime/node.exe'), ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { prepareLocal } from './apps/agent/src/engine/preparation.ts';
    import { syncClassroom } from './apps/agent/src/sources/classroom/sync.ts';
    import { createCanvas } from './apps/agent/src/engine/vendor/canvas/index.js';
    import { getDocument } from './apps/agent/src/engine/vendor/pdf.mjs';
    assert.equal(typeof prepareLocal, 'function');
    assert.equal(typeof syncClassroom, 'function');
    assert.equal(typeof getDocument, 'function');
    assert.equal(createCanvas(2, 2).toBuffer('image/png').toString('ascii', 1, 4), 'PNG');
  `], { cwd: stage, encoding: 'utf8', timeout: 30000 });
  assert.equal(dependencies.status, 0, dependencies.stderr);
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
