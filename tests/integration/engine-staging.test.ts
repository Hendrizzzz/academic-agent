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
  // The full engine runs work itself now (P-01), so the whole engine source ships, with only the
  // production libraries it imports. Nothing from developer tooling, tests or the desktop app.
  for (const required of [
    'apps/agent/src/main.ts', 'apps/agent/src/store/database.ts', 'apps/agent/src/store/migrations/006-providers-and-assignments.sql',
    'apps/agent/src/engine/service.ts', 'apps/agent/src/providers/registry.ts', 'apps/agent/src/workers/runner.ts',
    'packages/contracts/src/index.ts', 'engine.cmd', 'manifest.json', 'package.json', 'runtime/node.exe',
    'node_modules/docx/package.json', 'node_modules/pdfjs-dist/package.json', 'node_modules/@napi-rs/canvas/package.json',
  ]) assert.ok(files.includes(required), required);
  const tops = new Set(files.map(f => f.split('/')[0]));
  assert.deepEqual([...tops].sort(), ['apps', 'engine.cmd', 'manifest.json', 'node_modules', 'package.json', 'packages', 'runtime']);
  assert.ok(files.filter(f => f.startsWith('apps/')).every(f => f.startsWith('apps/agent/src/')));
  const libraries = new Set(files.filter(f => f.startsWith('node_modules/')).map(f => f.split('/').slice(1, f.split('/')[1].startsWith('@') ? 3 : 2).join('/')));
  assert.deepEqual([...libraries].sort(), ['@napi-rs/canvas', '@napi-rs/canvas-win32-x64-msvc', 'docx', 'fflate', 'nanoid', 'pdfjs-dist']);
  assert.ok(!files.some(f => /superpowers|playwright|electron|typescript|esbuild/i.test(f)));
  const manifest = JSON.parse(readFileSync(resolve(stage, 'manifest.json'), 'utf8'));
  assert.equal(manifest.distribution, 'DEVELOPMENT_HOST_COPY');
  assert.equal(manifest.nodeVersion, '24.19.0');
  assert.equal(manifest.productionProvenanceVerified, false);
  assert.equal(manifest.runtimeSha256, createHash('sha256').update(readFileSync(process.execPath)).digest('hex'));
  const env: NodeJS.ProcessEnv = { ...process.env, ACADEMIC_AGENT_TEST_STAGE_ROOT: stage };
  // Node suppresses nested test discovery when this runner-private flag is inherited.
  delete env.NODE_TEST_CONTEXT;
  const smoke = spawnSync(process.execPath, ['--test', 'tests/integration/engine-ipc.test.ts'], {
    cwd: root, env, encoding: 'utf8', timeout: 60000,
  });
  assert.equal(smoke.status, 0, smoke.stdout + smoke.stderr);
  assert.match(smoke.stdout, /headless-persist-reopen-and-reject-old-attempt/);
  assert.match(smoke.stdout, /tests 19\b/);
});
