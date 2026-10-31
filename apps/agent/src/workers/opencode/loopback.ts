import { Agent, request } from 'node:http';
import { Readable } from 'node:stream';
import { buildProbePost } from './protocol-requests.ts';
import type { ProbePostOperation } from './protocol-requests.ts';

const paths = new Set([
  '/openapi.json',
  '/api/config',
  '/api/model',
  '/api/model/default',
  '/api/provider',
  '/api/agent',
  '/api/event',
]);

export async function directLoopbackGet(
  endpoint: string,
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<Response> {
  if (!paths.has(path)) throw new Error('UNSAFE_LOOPBACK_TARGET');
  return sendLoopbackRequest(endpoint, path, 'GET', headers, signal);
}

export async function directProbePost(endpoint: string, operation: ProbePostOperation,
  headers: Record<string, string>, signal: AbortSignal): Promise<Response> {
  const request = buildProbePost(operation);
  return sendLoopbackRequest(endpoint, request.path, 'POST', headers, signal, request.body);
}

// The only inference-capable calls: create a session, prompt, interrupt, and read that session's
// messages. Paths are validated here again (defense in depth) and the caller must hold the gates.
const inferencePostPath = /^\/api\/session(?:\/[A-Za-z0-9_-]{1,128}\/(?:prompt|interrupt))?$/;
const inferenceGetPath = /^\/api\/session\/[A-Za-z0-9_-]{1,128}\/message\?order=asc&limit=200$/;

export async function directInferencePost(
  endpoint: string,
  request: { path: string; body?: string },
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<Response> {
  if (!inferencePostPath.test(request.path)) throw new Error('UNSAFE_LOOPBACK_TARGET');
  return sendLoopbackRequest(endpoint, request.path, 'POST', headers, signal, request.body);
}

export async function directInferenceGet(
  endpoint: string,
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<Response> {
  if (!inferenceGetPath.test(path)) throw new Error('UNSAFE_LOOPBACK_TARGET');
  return sendLoopbackRequest(endpoint, path, 'GET', headers, signal);
}

async function sendLoopbackRequest(endpoint: string, path: string, method: 'GET' | 'POST',
  headers: Record<string, string>, signal: AbortSignal, body?: string): Promise<Response> {
  let target: URL;
  try {
    target = new URL(endpoint);
    if (
      target.protocol !== 'http:' ||
      target.hostname !== '127.0.0.1' ||
      target.username ||
      target.password ||
      target.pathname !== '/' ||
      target.search ||
      target.hash ||
      !target.port ||
      target.port === '4096' ||
      Object.keys(headers).some(
        (key) => !['authorization', 'origin', 'accept'].includes(key.toLowerCase()),
      )
    )
      throw new Error();
  } catch {
    throw new Error('UNSAFE_LOOPBACK_TARGET');
  }
  // A fresh core HTTP agent has no proxyEnv. Do not use the engine's global
  // fetch/globalAgent, which can honor proxy environment variables or flags.
  return new Promise<Response>((resolve, reject) => {
    const agent = new Agent({ keepAlive: false });
    try {
      const outgoing = request(
        {
          hostname: '127.0.0.1',
          port: Number(target.port),
          path,
          method,
          headers: body === undefined ? headers : { ...headers, 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(body)) },
          agent,
          signal,
        },
        (incoming) => {
          const status = incoming.statusCode ?? 0;
          if (status >= 300 && status < 400) {
            incoming.destroy();
            reject(new Error('PRIVATE_HTTP_REDIRECT'));
            return;
          }
          try {
            const responseHeaders = new Headers();
            for (const [key, value] of Object.entries(incoming.headers)) {
              if (Array.isArray(value))
                for (const entry of value) responseHeaders.append(key, entry);
              else if (value !== undefined) responseHeaders.set(key, value);
            }
            const body =
              status === 204 || status === 205
                ? null
                : (Readable.toWeb(incoming) as ReadableStream<Uint8Array>);
            if (body === null) incoming.destroy();
            resolve(new Response(body, { status, headers: responseHeaders }));
          } catch {
            incoming.destroy();
            reject(new Error('PRIVATE_HTTP_UNAVAILABLE'));
          }
        },
      );
      outgoing.on('error', () => {
        agent.destroy();
        reject(new Error('PRIVATE_HTTP_UNAVAILABLE'));
      });
      outgoing.on('upgrade', (_, socket) => {
        socket.destroy();
        agent.destroy();
        reject(new Error('PRIVATE_HTTP_UNAVAILABLE'));
      });
      outgoing.end(body);
    } catch {
      agent.destroy();
      reject(new Error('PRIVATE_HTTP_UNAVAILABLE'));
    }
  });
}
