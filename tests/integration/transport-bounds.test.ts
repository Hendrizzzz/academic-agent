import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createConnection } from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { listenPipe } from '../../apps/agent/src/transport/pipe-server.ts';
import { hmac } from '../../apps/agent/src/transport/handshake.ts';

async function fixture(onRetire: () => void = () => {}) {
  const endpoint = '\\\\.\\pipe\\academic-agent-bounds-' + randomBytes(16).toString('hex');
  const server = await listenPipe(endpoint);
  const record = { version: 1 as const, endpoint, profileId: 'bounds', launchId: 'bounds', token: randomBytes(32).toString('hex'), issuedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86400000).toISOString(), pid: process.pid };
  let queries = 0;
  server.activate(record, () => { queries++; return { ok: true }; }, onRetire);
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

test('query-in-proof-state-never-dispatches', async () => {
  const f = await fixture(), c = await f.connect();
  try {
    c.send({ type: 'hello', version: 1, profileId: f.record.profileId, launchId: f.record.launchId, clientNonce: randomBytes(32).toString('hex') });
    assert.equal((await c.receive())?.type, 'challenge');
    c.send({ id: 'premature', op: 'ping' });
    assert.equal(await c.receive(), undefined);
    assert.equal(f.queries(), 0);
  } finally { c.socket.destroy(); await f.server.close(); }
});

test('frame-cap-stops-dispatch-after-64-total-frames', async () => {
  const f = await fixture(), c = await f.connect();
  try {
    const nonce = randomBytes(32).toString('hex');
    c.send({ type: 'hello', version: 1, profileId: f.record.profileId, launchId: f.record.launchId, clientNonce: nonce });
    const challenge = await c.receive();
    c.send({ type: 'authenticate', proof: hmac(f.record, 'client', nonce, String(challenge?.serverNonce)) });
    assert.equal((await c.receive())?.type, 'authenticated');
    // Handshake uses two frames. Exactly 62 subsequent requests may dispatch.
    for (let i = 0; i < 62; i++) { c.send({ id: String(i), op: 'ping' }); assert.equal((await c.receive())?.ok, true); }
    c.send({ id: 'overflow', op: 'ping' });
    assert.equal(await c.receive(), undefined);
    assert.equal(f.queries(), 62);
  } finally { c.socket.destroy(); await f.server.close(); }
});

test('nonce-cap-retires-dispatch-and-releases-pipe', { timeout: 60000 }, async t => {
  let clock = Date.now(), retirements = 0, closed: Promise<void> | undefined;
  t.mock.method(Date, 'now', () => clock);
  const f = await fixture(() => { retirements++; closed = f.server.close(); });
  try {
    // Exercise the real 16,384-entry cap; advance only the connection-rate clock.
    for (let i = 0; i <= 16384; i++) {
      if (i % 128 === 0) clock += 60001;
      const socket = createConnection(f.record.endpoint);
      socket.on('error', () => {});
      const ended = once(socket, 'close');
      const reply = new Promise<string>(resolve => {
        socket.once('data', bytes => resolve(String(bytes)));
        socket.once('close', () => resolve(''));
      });
      await once(socket, 'connect');
      socket.write(JSON.stringify({ type: 'hello', version: 1, profileId: f.record.profileId, launchId: f.record.launchId, clientNonce: i.toString(16).padStart(64, '0') }) + '\n');
      const response = await reply;
      socket.destroy(); await ended;
      if (i < 16384) assert.equal(JSON.parse(response).type, 'challenge');
      else assert.equal(response, '');
    }
    assert.equal(retirements, 1);
    assert.equal(f.queries(), 0);
    await closed;
    const replacement = await listenPipe(f.record.endpoint);
    await replacement.close();
  } finally { await f.server.close(); }
});
