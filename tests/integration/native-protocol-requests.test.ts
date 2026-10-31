import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { directProbePost } from '../../apps/agent/src/workers/opencode/loopback.ts';

test('protocol-requests-have-fixed-noninference-methods-paths-and-payloads', async () => {
  const received: { method: string | undefined; path: string | undefined; body: unknown }[] = [];
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const text = Buffer.concat(chunks).toString('utf8');
    received.push({ method: request.method, path: request.url, body: text ? JSON.parse(text) : null });
    if (request.url?.endsWith('/reply')) { response.writeHead(204); response.end(); }
    else { response.setHeader('content-type', 'application/json'); response.end('{"data":{}}'); }
  });
  try {
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    const address = server.address(); assert.ok(address && typeof address !== 'string');
    const endpoint = 'http://127.0.0.1:' + address.port;
    const headers = { authorization: 'Basic synthetic-only' };
    await (await directProbePost(endpoint, { kind: 'CREATE_SESSION', model: { providerID: 'fixture', id: 'free' } }, headers, AbortSignal.timeout(5000))).body?.cancel();
    await (await directProbePost(endpoint, { kind: 'REQUEST_PERMISSION', sessionID: 'session-1', requestID: 'request-1', action: 'read', resources: ['C:/synthetic/日本語.md'] }, headers, AbortSignal.timeout(5000))).body?.cancel();
    const reply = await directProbePost(endpoint, { kind: 'REJECT_PERMISSION', sessionID: 'session-1', requestID: 'request-1' }, headers, AbortSignal.timeout(5000));
    assert.equal(reply.status, 204); assert.equal(reply.body, null);
    await (await directProbePost(endpoint, { kind: 'INTERRUPT_SESSION', sessionID: 'session-1' }, headers, AbortSignal.timeout(5000))).body?.cancel();
    assert.deepEqual(received, [
      { method: 'POST', path: '/api/session', body: { title: 'Academic Agent no-inference protocol probe', agent: 'academic', model: { providerID: 'fixture', id: 'free' } } },
      { method: 'POST', path: '/api/session/session-1/permission', body: { id: 'request-1', action: 'read', resources: ['C:/synthetic/日本語.md'], save: [], metadata: {} } },
      { method: 'POST', path: '/api/session/session-1/permission/request-1/reply', body: { decision: 'reject' } },
      { method: 'POST', path: '/api/session/session-1/interrupt', body: null },
    ]);
  } finally {
    server.closeAllConnections();
    if (server.listening) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test('protocol-requests-cannot-prompt-run-grant-permissions-or-inject-paths', async () => {
  const requests = [
    { kind: 'PROMPT', sessionID: 'session-1', prompt: 'never sent' },
    { kind: 'RUN', model: { providerID: 'fixture', id: 'paid' } },
    { kind: 'REJECT_PERMISSION', sessionID: 'session-1', requestID: 'request-1', decision: 'always' },
    { kind: 'INTERRUPT_SESSION', sessionID: '../session-2/prompt' },
    { kind: 'REQUEST_PERMISSION', sessionID: 'session-1', requestID: 'request-1?x=1', action: 'read', resources: ['*'] },
    { kind: 'CREATE_SESSION', model: { providerID: 'fixture', id: 'free' }, prompt: 'never sent' },
    { kind: 'CREATE_SESSION', model: { providerID: 'fixture', id: 'free', extra: 'not allowed' } },
  ];
  for (const request of requests)
    await assert.rejects(directProbePost('http://127.0.0.1:54321', request as any, {}, AbortSignal.timeout(1000)), /UNSAFE_PROTOCOL_OPERATION/);
});
