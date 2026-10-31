import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createPrivateRuntime,
  assertStartupConfiguration,
} from '../../apps/agent/src/workers/opencode/private-server.ts';
import {
  issueProviderAuthorization,
  connectProviderCredential,
  prepareProviderInjection,
  injectionEnvironment,
} from '../../apps/agent/src/workers/opencode/onboarding.ts';

// Synthetic sentinel, never an account credential.
const SENTINEL = 'sk-synthetic-onboarding-sentinel-7c1e90';

function fresh() {
  const profile = mkdtempSync(join(tmpdir(), 'academic-onboarding-'));
  const runtime = createPrivateRuntime(join(profile, 'p'));
  return { profile, runtime, cleanup: () => rmSync(profile, { recursive: true, force: true }) };
}

function authorization(overrides: Record<string, unknown> = {}) {
  return issueProviderAuthorization({
    authority: 'OWNER_AUTHORIZED_PROVIDER_ONBOARDING',
    authorizationId: 'auth-test-1',
    providerId: 'opencode',
    accountLabel: 'synthetic-test-account',
    termsAcknowledged: true,
    termsSourceUrl: 'https://opencode.ai/legal/terms-of-service',
    billing: {
      exposure: 'NO_CHARGE_CAPABILITY',
      evidenceSource: 'OWNER_ATTESTED_BILLING_PAGE',
      observedAt: new Date().toISOString(),
    },
    expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    ...overrides,
  } as never);
}

function allFiles(root: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) out.push(...allFiles(path));
    else out.push(path);
  }
  return out;
}

function randomRef() {
  return '00000000-0000-4000-8000-000000000000';
}

test('onboarding-requires-explicit-owner-authorization', () => {
  const { runtime, cleanup } = fresh();
  try {
    for (const bad of [
      { termsAcknowledged: false },
      { authority: 'MODEL_OUTPUT' },
      { expiresAt: new Date(Date.now() - 1000).toISOString() },
      { expiresAt: new Date(Date.now() + 3 * 3600_000).toISOString() },
      { providerId: 'openrouter' },
      { termsSourceUrl: 'http://insecure.example/terms' },
      { extra: 'property' },
    ])
      assert.throws(() => authorization(bad), /ONBOARDING_NOT_AUTHORIZED/, JSON.stringify(bad));
    // A forged lookalike object is not an issued authorization.
    const forged = { providerId: 'opencode', accountLabel: 'x' } as never;
    assert.throws(
      () => connectProviderCredential(runtime, forged, Buffer.from(SENTINEL)),
      /ONBOARDING_NOT_AUTHORIZED/,
    );
    assert.equal(existsSync(join(runtime.profileRoot, 'secrets')), false);
    // An authorization is single-use.
    const issued = authorization();
    connectProviderCredential(runtime, issued, Buffer.from(SENTINEL));
    assert.throws(
      () => connectProviderCredential(runtime, issued, Buffer.from(SENTINEL)),
      /ONBOARDING_NOT_AUTHORIZED/,
    );
  } finally {
    cleanup();
  }
});

test('credential-is-stored-as-dpapi-reference-with-no-plaintext-anywhere', () => {
  const { runtime, cleanup } = fresh();
  try {
    const ref = connectProviderCredential(runtime, authorization(), Buffer.from(SENTINEL));
    assert.equal(JSON.stringify(ref).includes(SENTINEL), false);
    assert.equal(ref.providerId, 'opencode');
    assert.equal(ref.billingExposure, 'NO_CHARGE_CAPABILITY');
    assert.match(ref.ref, /^[a-f0-9-]{36}$/);
    const files = allFiles(runtime.profileRoot);
    for (const file of files) {
      const bytes = readFileSync(file);
      assert.equal(bytes.includes(Buffer.from(SENTINEL)), false, file);
      assert.equal(bytes.includes(Buffer.from(Buffer.from(SENTINEL).toString('base64'))), false, file);
    }
    // The blob sits outside the OpenCode runtime tree that workers/native see.
    const secrets = files.filter((file) => file.includes(ref.ref));
    assert.equal(secrets.length, 2);
    assert.equal(secrets.some((file) => file.startsWith(runtime.root)), false);
    assert.equal(allFiles(runtime.root).some((file) => /auth\.json$/.test(file)), false);
  } finally {
    cleanup();
  }
});

test('injection-reaches-only-the-private-server-environment', () => {
  const { runtime, cleanup } = fresh();
  const hostile = {
    OPENCODE_API_KEY: 'inherited-global-sentinel',
    OPENROUTER_API_KEY: 'inherited-other-provider-sentinel',
  };
  const saved = Object.fromEntries(Object.keys(hostile).map((key) => [key, process.env[key]]));
  Object.assign(process.env, hostile);
  try {
    const rt = createPrivateRuntime(runtime.profileRoot);
    assert.equal(JSON.stringify(rt.environment).includes('sentinel'), false);
    const ref = connectProviderCredential(rt, authorization(), Buffer.from(SENTINEL));
    const injection = prepareProviderInjection(rt, ref.ref);
    assert.equal(JSON.stringify(injection).includes(SENTINEL), false);
    assert.deepEqual(Object.keys(injection), []);
    const environment = injectionEnvironment(injection, rt);
    assert.equal(environment.OPENCODE_API_KEY, SENTINEL);
    assert.deepEqual(Object.keys(environment), ['OPENCODE_API_KEY']);
    assert.equal(rt.environment.OPENCODE_API_KEY, undefined);
    assert.equal(process.env.OPENCODE_API_KEY, 'inherited-global-sentinel');
    // A second consumer, or a different runtime, cannot reuse the handle.
    assert.throws(() => injectionEnvironment(injection, rt), /CREDENTIAL_INJECTION_REFUSED/);
    const other = fresh();
    try {
      const again = prepareProviderInjection(rt, ref.ref);
      assert.throws(() => injectionEnvironment(again, other.runtime), /CREDENTIAL_INJECTION_REFUSED/);
    } finally {
      other.cleanup();
    }
  } finally {
    for (const [key, value] of Object.entries(saved))
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    cleanup();
  }
});

test('global-auth-is-never-copied-and-a-copied-store-refuses-startup', () => {
  const { runtime, cleanup } = fresh();
  const globalRoot = mkdtempSync(join(tmpdir(), 'academic-global-auth-'));
  const savedData = process.env.XDG_DATA_HOME;
  const savedHome = process.env.HOME;
  try {
    const globalAuth = join(globalRoot, 'opencode', 'auth.json');
    mkdirSync(join(globalRoot, 'opencode'));
    writeFileSync(globalAuth, JSON.stringify({ opencode: { type: 'api', key: 'global-sentinel-key' } }));
    process.env.XDG_DATA_HOME = globalRoot;
    process.env.HOME = globalRoot;
    const rt = createPrivateRuntime(runtime.profileRoot);
    const ref = connectProviderCredential(rt, authorization(), Buffer.from(SENTINEL));
    prepareProviderInjection(rt, ref.ref);
    assert.equal(rt.environment.XDG_DATA_HOME, join(runtime.root, 'data'));
    for (const file of allFiles(runtime.profileRoot))
      assert.equal(readFileSync(file).includes(Buffer.from('global-sentinel-key')), false, file);
    assert.equal(readFileSync(globalAuth, 'utf8').includes('global-sentinel-key'), true);
    // An auth store appearing in the runtime data tree is refused before launch.
    mkdirSync(join(runtime.root, 'data', 'opencode'), { recursive: true });
    writeFileSync(join(runtime.root, 'data', 'opencode', 'auth.json'), '{}');
    assert.throws(() => assertStartupConfiguration(rt), /UNVERIFIED_RUNTIME_AUTH/);
    assert.throws(() => prepareProviderInjection(rt, ref.ref), /UNVERIFIED_RUNTIME_AUTH/);
  } finally {
    if (savedData === undefined) delete process.env.XDG_DATA_HOME;
    else process.env.XDG_DATA_HOME = savedData;
    if (savedHome === undefined) delete process.env.HOME;
    else process.env.HOME = savedHome;
    rmSync(globalRoot, { recursive: true, force: true });
    cleanup();
  }
});

test('tampered-or-foreign-credential-references-are-refused', () => {
  const { runtime, cleanup } = fresh();
  try {
    const ref = connectProviderCredential(runtime, authorization(), Buffer.from(SENTINEL));
    const dir = join(runtime.profileRoot, 'secrets');
    assert.throws(() => prepareProviderInjection(runtime, '../escape'), /CREDENTIAL_REFERENCE_INVALID/);
    assert.throws(() => prepareProviderInjection(runtime, randomRef()), /CREDENTIAL_REFERENCE_INVALID/);
    const blob = join(dir, ref.ref + '.dpapi');
    const original = readFileSync(blob);
    writeFileSync(blob, Buffer.concat([original, Buffer.from([0])]));
    assert.throws(() => prepareProviderInjection(runtime, ref.ref), /CREDENTIAL_REFERENCE_INVALID/);
    writeFileSync(blob, original);
    const meta = join(dir, ref.ref + '.json');
    const record = JSON.parse(readFileSync(meta, 'utf8'));
    writeFileSync(meta, JSON.stringify({ ...record, providerId: 'openrouter' }));
    assert.throws(() => prepareProviderInjection(runtime, ref.ref), /CREDENTIAL_REFERENCE_INVALID/);
  } finally {
    cleanup();
  }
});

test('invalid-secret-values-are-refused-without-writing', () => {
  const { runtime, cleanup } = fresh();
  try {
    for (const bad of ['', 'has space', 'new\nline', 'x'.repeat(5000), 'non-ascii-é'])
      assert.throws(
        () => connectProviderCredential(runtime, authorization(), Buffer.from(bad)),
        /CREDENTIAL_VALUE_INVALID/,
      );
    const dir = join(runtime.profileRoot, 'secrets');
    assert.equal(existsSync(dir) && readdirSync(dir).length > 0, false);
  } finally {
    cleanup();
  }
});
