import { test } from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import { protectSecret, unprotectSecret } from '../../apps/agent/src/secrets/dpapi.ts';

test('dpapi-roundtrip-no-plaintext', () => {
  const plaintext = Buffer.from('synthetic DPAPI test payload, not an account credential');
  const blob = protectSecret(plaintext);
  assert.equal(blob.includes(plaintext), false);
  assert.notDeepEqual(blob, plaintext);
  assert.deepEqual(unprotectSecret(blob), plaintext);
});

test('secret-never-in-argv-or-log', (t) => {
  const original = childProcess.spawnSync;
  const calls: Parameters<typeof childProcess.spawnSync>[] = [];
  t.mock.method(childProcess, 'spawnSync', (...args: Parameters<typeof childProcess.spawnSync>) => {
    calls.push(args);
    return original(...args);
  });
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });
  const plaintext = Buffer.from('synthetic argv sentinel 71b85f');
  assert.deepEqual(unprotectSecret(protectSecret(plaintext)), plaintext);
  assert.equal(calls.length, 2);
  for (const [executable, args, options] of calls) {
    assert.equal(
      executable,
      join(
        process.env.SystemRoot ?? 'C:\\Windows',
        'System32',
        'WindowsPowerShell',
        'v1.0',
        'powershell.exe',
      ),
    );
    assert.deepEqual((args as string[]).slice(0, 4), [
      '-NoLogo',
      '-NoProfile',
      '-NonInteractive',
      '-EncodedCommand',
    ]);
    const processSurface = JSON.stringify({ executable, args, env: options?.env });
    assert.equal(processSurface.includes(plaintext.toString()), false);
    assert.equal(processSurface.includes(plaintext.toString('base64')), false);
    assert.equal(options?.windowsHide, true);
    assert.equal(options?.shell, undefined);
  }
});

test('constrained-language-fails-closed', (t) => {
  const original = childProcess.spawnSync;
  t.mock.method(
    childProcess,
    'spawnSync',
    (executable: string, args: string[], options: childProcess.SpawnSyncOptions) => {
      const changed = [...args];
      const index = changed.indexOf('-EncodedCommand') + 1;
      const script = Buffer.from(changed[index], 'base64').toString('utf16le');
      changed[index] = Buffer.from(
        "$ExecutionContext.SessionState.LanguageMode = 'ConstrainedLanguage'\n" + script,
        'utf16le',
      ).toString('base64');
      return original(executable, changed, options);
    },
  );
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });
  assert.throws(() => protectSecret(Buffer.from('inert constrained-mode payload')), {
    message: 'SECRET_STORE_UNAVAILABLE',
  });
});

test('missing-dpapi-helper-fails-closed-without-private-error-details', (t) => {
  t.mock.method(childProcess, 'spawnSync', () => ({
    pid: 0,
    output: [],
    stdout: '',
    stderr: 'private helper error must not escape',
    status: null,
    signal: null,
    error: Object.assign(new Error('private executable path must not escape'), { code: 'ENOENT' }),
  }));
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });
  assert.throws(() => protectSecret(Buffer.from('inert missing-helper payload')), {
    message: 'SECRET_STORE_UNAVAILABLE',
  });
});

test('invalid-protected-blob-is-not-treated-as-plaintext', () => {
  assert.throws(() => unprotectSecret(Buffer.from('not a DPAPI blob')), {
    message: 'SECRET_STORE_UNAVAILABLE',
  });
});
