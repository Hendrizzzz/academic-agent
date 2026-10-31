import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import type { Server } from 'node:net';
import { once } from 'node:events';
import { nativeListenerOwned } from '../../apps/agent/src/workers/opencode/listeners.ts';

async function close(server: Server): Promise<void> {
  if (server.listening)
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
}

test('real-ipv6-listener-on-same-port-invalidates-exclusive-ipv4-ownership', async () => {
  const ipv4 = createServer(),
    ipv6 = createServer();
  try {
    ipv4.listen({ host: '127.0.0.1', port: 0 });
    await once(ipv4, 'listening');
    const address = ipv4.address();
    assert.ok(address && typeof address !== 'string');
    assert.equal(nativeListenerOwned(address.port, process.pid), true);
    ipv6.listen({ host: '::1', port: address.port, ipv6Only: true });
    await once(ipv6, 'listening');
    assert.equal(nativeListenerOwned(address.port, process.pid), false);
    await close(ipv6);
    assert.equal(nativeListenerOwned(address.port, process.pid), true);
    assert.equal(nativeListenerOwned(address.port, process.pid + 1), false);
  } finally {
    await close(ipv6);
    await close(ipv4);
  }
});
