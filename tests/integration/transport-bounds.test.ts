import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createConnection } from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { listenPipe } from '../../apps/agent/src/transport/pipe-server.ts';
import { hmac } from '../../apps/agent/src/transport/handshake.ts';

async function fixture() {
  const endpoint = '\\\\.\\pipe\\academic-agent-bounds-' + randomBytes(16).toString('hex');
  const server = await listenPipe(endpoint);
  const record = { version: 1 as const, endpoint, profileId: 'bounds', launchId: 'bounds', token: randomBytes(32).toString('hex'), issuedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86400000).toISOString(), pid: process.pid };
  let queries = 0;
  server.activate(record, () => { queries++; return { ok: true }; });
  async function connect() {
    const socket = createConnection(endpoint);
    socket.on('error', () => {});
    const messages: Record<string, unknown>[] = [];
    let buffer = '';
    socket.on('data', bytes => {
      buffer += String(bytes);
      let index: number;
      while ((index = buffer.indexOf('\n')) >= 0) { messages.push(JSON.parse(buffer.slice(0, index))); buffer = buffer.slice(index + 1); }
    });
    await once(socket, 'connect');
    return { socket, send(value: unknown) { socket.write(JSON.stringify(value) + '\n'); }, async receive() {
      for (let i = 0; i < 100; i++) { if (messages.length) return messages.shift(); if (socket.destroyed) return undefined; await delay(5); }
      throw new Error('RESPONSE_TIMEOUT');
    } };
  }
  return { server, record, connect, queries: () => queries };
}

test('connection-limit-rejects-overflow-and-releases-slots', async () => {
  const f = await fixture(), held = [];
  try {
    for (let i = 0; i < 32; i++) held.push(await f.connect());
    const overflow = await f.connect();
    assert.equal(await overflow.receive(), undefined);
    held.forEach(c => c.socket.destroy());
    await delay(20);
    const valid = await f.connect();
    try {
      valid.send({ type: 'hello', version: 1, profileId: f.record.profileId, launchId: f.record.launchId, clientNonce: randomBytes(32).toString('hex') });
      assert.equal((await valid.receive())?.type, 'challenge');
    } finally { valid.socket.destroy(); }
    assert.equal(f.queries(), 0);
  } finally { held.forEach(c => c.socket.destroy()); await f.server.close(); }
});

test('connection-rate-refuses-burst-and-recovers-next-window', async t => {
  let clock = Date.now();
  t.mock.method(Date, 'now', () => clock);
  const f = await fixture();
  try {
    for (let i = 0; i < 256; i++) { const c = await f.connect(); c.socket.destroy(); }
    const overflow = await f.connect();
    assert.equal(await overflow.receive(), undefined);
    clock += 60001;
    const valid = await f.connect();
    try {
      valid.send({ type: 'hello', version: 1, profileId: f.record.profileId, launchId: f.record.launchId, clientNonce: randomBytes(32).toString('hex') });
      assert.equal((await valid.receive())?.type, 'challenge');
    } finally { valid.socket.destroy(); }
    assert.equal(f.queries(), 0);
  } finally { await f.server.close(); }
});

test('expiry-fences-an-already-authenticated-connection', async t => {
  let clock = Date.now();
  t.mock.method(Date, 'now', () => clock);
  const f = await fixture(), c = await f.connect();
  try {
    const nonce = randomBytes(32).toString('hex');
    c.send({ type: 'hello', version: 1, profileId: f.record.profileId, launchId: f.record.launchId, clientNonce: nonce });
    const challenge = await c.receive();
    c.send({ type: 'authenticate', proof: hmac(f.record, 'client', nonce, String(challenge?.serverNonce)) });
    assert.equal((await c.receive())?.type, 'authenticated');
    clock = Date.parse(f.record.expiresAt);
    c.send({ id: 'expired', op: 'ping' });
    assert.equal(await c.receive(), undefined);
    assert.equal(f.queries(), 0);
  } finally { c.socket.destroy(); await f.server.close(); }
});
