import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import {
  createPrivateRuntime,
  assertStartupConfiguration,
} from '../../apps/agent/src/workers/opencode/private-server.ts';
import {
  buildConfiguration,
  writeRuntimeConfiguration,
} from '../../apps/agent/src/workers/opencode/configuration.ts';
import { routeEvidence } from '../fixtures/opencode/route-evidence.ts';
import { safeGeneratedConfiguration } from '../../apps/agent/src/workers/opencode/startup.ts';

test('generated-config-rejects-alias-price-permission-and-unclassified-field-overrides', (t) => {
  const runtime = fixture(t);
  const configuration = buildConfiguration({
    model: 'fixture/free',
    catalog: routeEvidence().catalog,
    workspace: join(runtime.profileRoot, 'workspaces', 'attempt'),
    runtimeRoot: runtime.root,
  });
  const mutations: ((value: any) => void)[] = [
    (value) => (value.providers.fixture.models.free.modelID = 'paid'),
    (value) =>
      (value.providers.fixture.models.free.cost = [
        { input: 0, output: 0, cache: { read: 0, write: 0 } },
      ]),
    (value) => (value.permissions = [{ action: '*', resource: '*', effect: 'allow' }]),
    (value) =>
      (value.agents.academic.permissions = [{ action: '*', resource: '*', effect: 'allow' }]),
    (value) => (value.default_agent = 'unclassified'),
    (value) => (value.agents.academic.mode = 'all'),
    (value) => (value.agents.academic.steps = 1000),
    (value) => (value.mcp.timeout = { execution: 100000 }),
    (value) => (value.watcher = {}),
    (value) => (value.media = {}),
    (value) => (value.tool_output = {}),
  ];
  for (const mutate of mutations) {
    const value = structuredClone(configuration);
    mutate(value);
    assert.equal(safeGeneratedConfiguration(value, runtime.root), false, mutate.toString());
  }
});

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'academic-startup-boundary-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return createPrivateRuntime(root);
}

test('unrecognized-existing-config-is-refused-before-any-native-startup', (t) => {
  const runtime = fixture(t);
  writeFileSync(
    runtime.configPath,
    JSON.stringify({ plugins: ['inert-never-loaded'], warming: false }),
  );
  assert.throws(() => createPrivateRuntime(runtime.profileRoot), /UNVERIFIED_EXISTING_CONFIG/);
});

test('runtime-config-drift-is-refused-before-process-start', (t) => {
  const runtime = fixture(t);
  writeFileSync(runtime.configPath, JSON.stringify({ plugins: [], warming: true }));
  assert.throws(() => assertStartupConfiguration(runtime), /STARTUP_CONFIG_DRIFT/);
});

test('config-directory-plugin-sentinel-is-refused-without-loading-code', (t) => {
  const runtime = fixture(t);
  const directory = join(dirname(runtime.configPath), 'plugin');
  mkdirSync(directory);
  writeFileSync(join(directory, 'inert-sentinel.txt'), 'NONEXECUTABLE_SENTINEL');
  assert.throws(() => assertStartupConfiguration(runtime), /UNVERIFIED_CONFIG_DIRECTORY/);
});

test('private-home-compatibility-roots-are-refused-before-native-skill-loading', (t) => {
  const runtime = fixture(t);
  for (const name of ['.agents', '.claude']) {
    const directory = join(runtime.environment.HOME!, name, 'skills', 'inert');
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, 'SKILL.md'), 'NONEXECUTABLE_SENTINEL');
    assert.throws(() => assertStartupConfiguration(runtime), /UNVERIFIED_HOME_CONFIG/);
    rmSync(join(runtime.environment.HOME!, name), { recursive: true });
  }
});

test('ancestor-project-config-is-refused-before-any-plugin-can-load', (t) => {
  const runtime = fixture(t);
  writeFileSync(
    join(runtime.profileRoot, 'opencode.json'),
    JSON.stringify({ warming: false, plugins: [], agents: { inertSentinel: { disabled: true } } }),
  );
  assert.throws(() => assertStartupConfiguration(runtime), /UNVERIFIED_ANCESTOR_CONFIG/);
});

test('engine-generated-config-reopens-with-its-sealed-fingerprint', (t) => {
  const runtime = fixture(t);
  const configuration = buildConfiguration({
    model: 'fixture/free',
    catalog: routeEvidence().catalog,
    workspace: join(runtime.profileRoot, 'workspaces', 'attempt'),
    runtimeRoot: runtime.root,
  });
  writeRuntimeConfiguration(runtime, configuration);
  assert.doesNotThrow(() => assertStartupConfiguration(runtime));
  const reopened = createPrivateRuntime(runtime.profileRoot);
  assert.doesNotThrow(() => assertStartupConfiguration(reopened));
});
