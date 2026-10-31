import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  mkdirSync,
  symlinkSync,
  writeFileSync,
  realpathSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createPrivateRuntime,
  metadataArguments,
  selectionProbeArguments,
  readPrivateMetadata,
} from '../../apps/agent/src/workers/opencode/private-server.ts';

test('metadata-discovery-disables-background-model-and-integration-behavior', () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-discovery-config-'));
  try {
    const runtime = createPrivateRuntime(root),
      config = JSON.parse(readFileSync(runtime.configPath, 'utf8'));
    assert.equal(config.warming, false);
    assert.equal(config.share, 'disabled');
    assert.equal(config.update, 'disable');
    assert.equal(config.compaction.auto, false);
    assert.equal(config.websearch, false);
    assert.equal(config.lsp, false);
    assert.equal(config.formatter, false);
    assert.equal(config.snapshots, false);
    assert.deepEqual(config.skills, []);
    assert.deepEqual(config.mcp.servers, {});
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('exact-known-legacy-bootstrap-upgrades-after-privacy-check-without-touching-drafts', () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-discovery-legacy-'));
  try {
    const runtime = createPrivateRuntime(root);
    mkdirSync(join(root, 'workspaces'));
    writeFileSync(join(root, 'workspaces', 'draft.txt'), 'retained draft');
    writeFileSync(runtime.configPath, '{"plugins":[]}\n');
    const reopened = createPrivateRuntime(root);
    assert.equal(JSON.parse(readFileSync(reopened.configPath, 'utf8')).warming, false);
    assert.equal(readFileSync(join(root, 'workspaces', 'draft.txt'), 'utf8'), 'retained draft');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('private-runtime-roots-and-environment-exclude-global-auth-and-integrations', () => {
  const root = mkdtempSync(join(tmpdir(), 'academic-runtime-env-'));
  try {
    const runtime = createPrivateRuntime(root);
    for (const key of [
      'XDG_CONFIG_HOME',
      'XDG_DATA_HOME',
      'XDG_STATE_HOME',
      'XDG_CACHE_HOME',
      'OPENCODE_DB',
      'OPENCODE_CONFIG',
      'OPENCODE_CONFIG_DIR',
    ]) {
      assert.ok(
        runtime.environment[key]?.startsWith(
          join(realpathSync.native(root), 'opencode-runtime') + '\\',
        ),
        key,
      );
    }
    assert.equal(runtime.environment.ANTHROPIC_API_KEY, undefined);
    assert.equal(runtime.environment.OPENAI_API_KEY, undefined);
    assert.equal(runtime.environment.OPENCODE_CONFIG_CONTENT, undefined);
    assert.equal(runtime.environment.OPENCODE_CONFIG_PROJECT_DISABLE, '1');
    assert.equal(runtime.environment.OPENCODE_DISABLE_CLAUDE_CODE, '1');
    assert.deepEqual(JSON.parse(readFileSync(runtime.configPath, 'utf8')).plugins, []);
    assert.equal(
      readFileSync(join(root, '.academic-agent-profile'), 'utf8'),
      'AcademicAgent profile v1\n',
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('metadata-wrapper-never-emits-bare-client-or-inference-operations', () => {
  assert.deepEqual(metadataArguments('GET', '/api/model'), [
    'api',
    '--standalone',
    'GET',
    '/api/model',
  ]);
  assert.throws(
    () => metadataArguments('POST', '/api/session/message'),
    /UNSAFE_METADATA_OPERATION/,
  );
  assert.throws(
    () => metadataArguments('GET', 'https://unowned.invalid/api/model'),
    /UNSAFE_METADATA_OPERATION/,
  );
  assert.throws(() => metadataArguments('POST', '/api/session'), /UNSAFE_METADATA_OPERATION/);
});

test('runtime-junction-refusal-preserves-outside-sentinel', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'academic-runtime-link-'));
  const root = join(fixture, 'profile'),
    outside = join(fixture, 'outside');
  mkdirSync(root);
  mkdirSync(outside);
  try {
    createPrivateRuntime(root);
    rmSync(join(root, 'opencode-runtime', 'cache'), { recursive: true });
    writeFileSync(join(outside, 'sentinel'), 'outside bytes');
    symlinkSync(outside, join(root, 'opencode-runtime', 'cache'), 'junction');
    assert.throws(
      () => createPrivateRuntime(root),
      /PROFILE_PRIVACY_UNAVAILABLE|PROFILE_REPARSE_POINT/,
    );
    assert.equal(readFileSync(join(outside, 'sentinel'), 'utf8'), 'outside bytes');
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});

test('selection-probe-is-metadata-only-and-cannot-name-arbitrary-api-actions', () => {
  const create = selectionProbeArguments('CREATE', { providerID: 'synthetic', id: 'disabled' });
  assert.deepEqual(create.slice(0, 4), ['api', '--standalone', 'POST', '/api/session']);
  assert.deepEqual(JSON.parse(create[5]).model, { providerID: 'synthetic', id: 'disabled' });
  assert.equal(JSON.parse(create[5]).title, 'Academic Agent no-inference selection probe');
  assert.throws(
    () =>
      selectionProbeArguments('SWITCH', { providerID: 'synthetic', id: 'disabled' }, '../outside'),
    /UNSAFE_METADATA_OPERATION/,
  );
});

test('forged-runtime-and-binary-handles-cannot-start-a-process', () => {
  assert.throws(
    () =>
      readPrivateMetadata(
        {
          profileId: 'forged',
          profileRoot: 'C:\\forged',
          root: 'C:\\forged',
          configPath: 'C:\\forged',
          environment: {},
        },
        { path: 'C:\\forged.exe', version: '2.1.4', sha256: 'a'.repeat(64) },
        '/api/model',
      ),
    /UNOWNED_RUNTIME/,
  );
});
