import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseServerGreeting,
  listenerOwnedBy,
  serverMetadataPath,
  startPrivateServer,
  readServerMetadata,
  stopPrivateServer,
} from '../../apps/agent/src/workers/opencode/server.ts';

test('private-server-greeting-requires-one-ephemeral-loopback-url-without-credentials', () => {
  assert.equal(parseServerGreeting('{"url":"http://127.0.0.1:54321"}\n').port, 54321);
  for (const url of [
    'http://0.0.0.0:54321',
    'http://localhost:54321',
    'http://127.0.0.1:4096',
    'http://127.0.0.1:0',
    'https://127.0.0.1:54321',
    'http://u:p@127.0.0.1:54321',
    'http://127.0.0.1:54321/path',
    'http://127.0.0.1:54321?x=1',
    'http://127.0.0.1:54321/#x',
  ])
    assert.throws(() => parseServerGreeting(JSON.stringify({ url })), /UNVERIFIED_SERVER_GREETING/);
  for (const text of [
    'not JSON',
    '{"url":"http://127.0.0.1:54321","token":"untrusted"}',
    '{"url":"http://127.0.0.1:54321"}\n{"url":"http://127.0.0.1:54322"}',
  ])
    assert.throws(() => parseServerGreeting(text), /UNVERIFIED_SERVER_GREETING/);
});

test('private-listener-ownership-is-exact-in-pid-address-port-and-cardinality', () => {
  const line = '  TCP    127.0.0.1:54321    0.0.0.0:0    LISTENING    1234\r\n';
  assert.equal(listenerOwnedBy(line, 54321, 1234), true);
  assert.equal(listenerOwnedBy(line, 54321, 1235), false);
  assert.equal(listenerOwnedBy(line, 5432, 1234), false);
  assert.equal(listenerOwnedBy(line + line, 54321, 1234), false);
  assert.equal(listenerOwnedBy(line.replace('127.0.0.1', '0.0.0.0'), 54321, 1234), false);
  assert.equal(listenerOwnedBy(line + line.replace('127.0.0.1', '[::]'), 54321, 1234), false);
  assert.equal(listenerOwnedBy(line.replace('LISTENING', 'ESTABLISHED'), 54321, 1234), false);
  assert.equal(listenerOwnedBy(line, 54321, 0), false);
});

test('server-metadata-cannot-be-used-for-inference-arbitrary-urls-or-secret-operations', () => {
  assert.equal(serverMetadataPath('/api/config'), '/api/config');
  for (const path of [
    '/api/session',
    '/api/session/s/prompt',
    '/api/auth',
    '/api/shell',
    'http://127.0.0.1:54321/api/config',
    '//school.invalid/write',
    '/api/config?next=secret',
    '/api/config/../auth',
    '/api/config#x',
  ])
    assert.throws(() => serverMetadataPath(path), /UNSAFE_METADATA_OPERATION/);
});

test('serialized-server-and-runtime-forgeries-never-start-or-attach', async () => {
  await assert.rejects(startPrivateServer({} as any, {} as any), /UNOWNED_RUNTIME/);
  await assert.rejects(
    readServerMetadata({ id: 'forged' } as any, '/api/config'),
    /UNOWNED_PRIVATE_SERVER/,
  );
  await assert.rejects(stopPrivateServer({ id: 'forged' } as any), /UNOWNED_PRIVATE_SERVER/);
});
