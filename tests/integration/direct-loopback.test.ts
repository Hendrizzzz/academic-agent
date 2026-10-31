import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import type { Duplex } from 'node:stream';
import { directLoopbackGet } from '../../apps/agent/src/workers/opencode/loopback.ts';

async function listen(server: Server): Promise<string> {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return 'http://127.0.0.1:' + address.port;
}
async function close(server: Server): Promise<void> {
  server.closeAllConnections();
  if (server.listening)
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
}

test('private-metadata-and-sse-bypass-real-environment-proxy-without-leaking-auth', async () => {
  const proxyRequests: { url: string | undefined; authorization: string | undefined }[] = [];
  const directRequests: { url: string | undefined; authorization: string | undefined }[] = [];
  const origin = createServer((request, response) => {
    directRequests.push({ url: request.url, authorization: request.headers.authorization });
    if (request.url === '/api/event') {
      response.setHeader('content-type', 'text/event-stream');
      response.end('data: {"source":"DIRECT_SSE"}\n\n');
    } else {
      response.setHeader('content-type', 'application/json');
      response.end('{"source":"DIRECT_METADATA"}');
    }
  });
  const poison = createServer((request, response) => {
    proxyRequests.push({ url: request.url, authorization: request.headers.authorization });
    response.setHeader('content-type', 'application/json');
    response.end('{"source":"POISON_PROXY"}');
  });
  const proxy = createServer((request, response) => poison.emit('request', request, response));
  const tunnels = new Set<Duplex>();
  let expectedAuthority = '';
  proxy.on('connect', (request, socket, head) => {
    if (request.url !== expectedAuthority) {
      socket.destroy();
      return;
    }
    tunnels.add(socket);
    socket.once('close', () => tunnels.delete(socket));
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head.length) socket.unshift(head);
    poison.emit('connection', socket);
  });
  let child: ReturnType<typeof spawn> | undefined;
  try {
    const endpoint = await listen(origin),
      proxyEndpoint = await listen(proxy);
    expectedAuthority = new URL(endpoint).host;
    const moduleUrl = new URL('../../apps/agent/src/workers/opencode/loopback.ts', import.meta.url)
      .href;
    const source = `import {directLoopbackGet} from ${JSON.stringify(moduleUrl)};
      const endpoint=${JSON.stringify(endpoint)}, headers={authorization:'Basic synthetic-only'};
      const control=await(await fetch(endpoint+'/proxy-control',{signal:AbortSignal.timeout(5000)})).json();
      const metadata=await(await directLoopbackGet(endpoint,'/openapi.json',headers,AbortSignal.timeout(5000))).json();
      const sse=await(await directLoopbackGet(endpoint,'/api/event',headers,AbortSignal.timeout(5000))).text();
      console.log(JSON.stringify({control,metadata,sse}));`;
    const environment: NodeJS.ProcessEnv = {
      SystemRoot: process.env.SystemRoot,
      WINDIR: process.env.WINDIR,
      SystemDrive: process.env.SystemDrive,
      HTTP_PROXY: proxyEndpoint,
      HTTPS_PROXY: proxyEndpoint,
      ALL_PROXY: proxyEndpoint,
      http_proxy: proxyEndpoint,
      https_proxy: proxyEndpoint,
      all_proxy: proxyEndpoint,
      NO_PROXY: '',
      no_proxy: '',
      NODE_USE_ENV_PROXY: '1',
    };
    child = spawn(process.execPath, ['--use-env-proxy', '--input-type=module', '-e', source], {
      env: environment,
      windowsHide: true,
    });
    let stdout = '',
      stderr = '';
    child.stdout!.on('data', (chunk) => {
      stdout += chunk;
      if (stdout.length > 65536) child!.kill();
    });
    child.stderr!.on('data', (chunk) => {
      stderr += chunk;
      if (stderr.length > 65536) child!.kill();
    });
    const timer = setTimeout(() => child!.kill(), 15000);
    let result: number | null;
    try {
      result = await new Promise((resolve, reject) => {
        child!.once('error', reject);
        child!.once('close', resolve);
      });
    } finally {
      clearTimeout(timer);
    }
    assert.equal(result, 0, stderr);
    const output = JSON.parse(stdout);
    assert.deepEqual(
      output.control,
      { source: 'POISON_PROXY' },
      'the control must prove the engine proxy environment is active',
    );
    assert.equal(proxyRequests.length, 1, 'only the global-fetch control may reach the proxy');
    assert.equal(proxyRequests[0].authorization, undefined);
    assert.deepEqual(output.metadata, { source: 'DIRECT_METADATA' });
    assert.equal(output.sse, 'data: {"source":"DIRECT_SSE"}\n\n');
    assert.deepEqual(directRequests, [
      { url: '/openapi.json', authorization: 'Basic synthetic-only' },
      { url: '/api/event', authorization: 'Basic synthetic-only' },
    ]);
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) child.kill();
    for (const socket of tunnels) socket.destroy();
    await close(poison);
    await close(proxy);
    await close(origin);
  }
});

test('direct-loopback-client-does-not-follow-redirects-or-accept-arbitrary-targets', async () => {
  let hits = 0;
  const origin = createServer((_, response) => {
    hits++;
    response.writeHead(302, { location: 'http://example.invalid/credential-sink' });
    response.end();
  });
  try {
    const endpoint = await listen(origin);
    await assert.rejects(
      directLoopbackGet(endpoint, '/openapi.json', {}, AbortSignal.timeout(5000)),
    );
    assert.equal(hits, 1);
    for (const target of [
      'http://example.invalid:12345',
      'http://localhost:12345',
      'http://u:p@127.0.0.1:12345',
      'http://127.0.0.1:12345/path',
    ])
      await assert.rejects(
        directLoopbackGet(target, '/openapi.json', {}, AbortSignal.timeout(1000)),
        /UNSAFE_LOOPBACK_TARGET/,
      );
    await assert.rejects(
      directLoopbackGet(endpoint, '//example.invalid/path', {}, AbortSignal.timeout(1000)),
      /UNSAFE_LOOPBACK_TARGET/,
    );
    assert.equal(hits, 1);
  } finally {
    await close(origin);
  }
});

test('direct-sse-body-abort-closes-the-real-loopback-response', async () => {
  let closedResolve: () => void = () => {};
  const closed = new Promise<void>((resolve) => {
    closedResolve = resolve;
  });
  const origin = createServer((_, response) => {
    response.setHeader('content-type', 'text/event-stream');
    response.write('data: {}\n\n');
    response.once('close', closedResolve);
  });
  try {
    const endpoint = await listen(origin),
      controller = new AbortController();
    const response = await directLoopbackGet(endpoint, '/api/event', {}, controller.signal);
    const reader = response.body!.getReader();
    assert.equal((await reader.read()).done, false);
    controller.abort();
    await assert.rejects(reader.read());
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        closed,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('RESPONSE_NOT_CLOSED')), 5000);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  } finally {
    await close(origin);
  }
});
