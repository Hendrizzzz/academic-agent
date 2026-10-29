import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConfiguration,
  verifyConfigurationSources,
} from '../../apps/agent/src/workers/opencode/configuration.ts';
import { inspectCapabilities } from '../../apps/agent/src/workers/opencode/capabilities.ts';
import { routeEvidence } from '../fixtures/opencode/route-evidence.ts';

test('generated-config-disables-all-nonfree-siblings-and-every-unused-surface', () => {
  const catalog = routeEvidence().catalog;
  catalog.push({
    ...catalog[0],
    id: 'paid-sibling',
    cost: [{ input: 0, output: 1, cache: { read: 0, write: 0 } }],
  });
  const config = buildConfiguration({
    model: 'fixture/free',
    catalog,
    workspace: 'C:\\private\\workspaces\\attempt',
    runtimeRoot: 'C:\\private\\opencode-runtime',
  });
  assert.equal(config.providers.fixture.models['paid-sibling'].disabled, true);
  assert.equal(config.providers.fixture.models.free.disabled, false);
  assert.equal(config.model, 'fixture/free');
  assert.equal(config.update, 'disable');
  assert.equal(config.share, 'disabled');
  assert.equal(config.warming, false);
  assert.equal(config.websearch, false);
  assert.equal(config.compaction.auto, false);
  assert.deepEqual(config.plugins, []);
  assert.deepEqual(config.skills, []);
  assert.deepEqual(config.references, {});
  assert.deepEqual(config.instructions, []);
  assert.ok(
    config.policies.some(
      (rule) =>
        rule.action === 'integration.use' && rule.resource === '*' && rule.effect === 'deny',
    ),
  );
  for (const agent of Object.values(config.agents)) assert.equal(agent.model, 'fixture/free');
});

test('configuration-refuses-nonfree-selection-and-runtime-workspace-overlap', () => {
  const catalog = routeEvidence().catalog;
  assert.throws(
    () =>
      buildConfiguration({
        model: 'fixture/missing',
        catalog,
        workspace: 'C:\\private\\workspaces\\attempt',
        runtimeRoot: 'C:\\private\\opencode-runtime',
      }),
    /MODEL_NOT_FREE/,
  );
  assert.throws(
    () =>
      buildConfiguration({
        model: 'fixture/free',
        catalog,
        workspace: 'C:\\private',
        runtimeRoot: 'C:\\private\\opencode-runtime',
      }),
    /UNSAFE_WORKSPACE/,
  );
});

test('inert-global-mcp-and-plugin-sources-are-rejected-without-loading-code', () => {
  const runtime = {
    profileRoot: 'C:\\private',
    root: 'C:\\private\\opencode-runtime',
    configPath: 'C:\\private\\opencode-runtime\\config\\opencode.json',
    environment: {},
  };
  const generated = { plugins: [] };
  const expected = [{ type: 'document', path: runtime.configPath, info: generated }];
  assert.equal(verifyConfigurationSources(runtime, expected, generated).verified, true);
  const untrusted = [
    {
      type: 'document',
      path: 'C:\\synthetic-global\\opencode.json',
      info: { plugins: ['never-load-sentinel'], mcp: { servers: { sentinel: {} } } },
    },
  ];
  assert.throws(
    () => verifyConfigurationSources(runtime, [...untrusted, ...expected], generated),
    /UNVERIFIED_CONFIG_SOURCE/,
  );
});

test('unexpected-config-document-and-effective-drift-are-not-silently-merged', () => {
  const runtime = {
    profileRoot: 'C:\\private',
    root: 'C:\\private\\opencode-runtime',
    configPath: 'C:\\private\\opencode-runtime\\config\\opencode.json',
    environment: {},
  };
  assert.throws(
    () =>
      verifyConfigurationSources(
        runtime,
        [{ type: 'document', path: runtime.configPath, info: { plugins: ['unexpected'] } }],
        { plugins: [] },
      ),
    /CONFIGURATION_DRIFT/,
  );
  assert.throws(
    () => verifyConfigurationSources(runtime, [], { plugins: [] }),
    /UNVERIFIED_CONFIG_SOURCE/,
  );
});

test('missing-or-upgraded-capability-schema-is-not-enforcement-proof', () => {
  assert.throws(() => inspectCapabilities({}), /UNVERIFIED_CAPABILITIES/);
  assert.throws(
    () =>
      inspectCapabilities({
        components: { schemas: { 'Config.InfoEncoded': { properties: { future_key: {} } } } },
        paths: {},
      }),
    /UNVERIFIED_CONFIG/,
  );
});

test('known-v2-model-and-empty-collection-encoding-is-compared-semantically', () => {
  const runtime = {
    profileRoot: 'C:\\private',
    root: 'C:\\private\\opencode-runtime',
    configPath: 'C:\\private\\opencode-runtime\\config\\opencode.json',
    environment: {},
  };
  const generated = {
    model: 'fixture/free',
    agents: { title: { model: 'fixture/free' } },
    mcp: { servers: {} },
    experimental: { policies: [] },
    plugins: [],
  };
  const encoded = {
    model: { providerID: 'fixture', model: 'free' },
    agents: { title: { model: { providerID: 'fixture', model: 'free' } } },
    mcp: {},
    experimental: {},
    plugins: [],
  };
  assert.equal(
    verifyConfigurationSources(
      runtime,
      [{ type: 'document', path: runtime.configPath, info: encoded }],
      generated,
    ).verified,
    true,
  );
  const changed = structuredClone(encoded);
  changed.model.providerID = 'unapproved';
  assert.throws(
    () =>
      verifyConfigurationSources(
        runtime,
        [{ type: 'document', path: runtime.configPath, info: changed }],
        generated,
      ),
    /CONFIGURATION_DRIFT/,
  );
});
