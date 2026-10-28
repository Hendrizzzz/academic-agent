import { createServer } from 'node:net';
import type { Socket } from 'node:net';
import { randomBytes } from 'node:crypto';
import { StringDecoder } from 'node:string_decoder';
import { hmac, validProof } from './handshake.ts';
import type { EndpointRecord } from './handshake.ts';

export async function listenPipe(endpoint: string) {
  let record: EndpointRecord | undefined;
  let dispatch: ((request: unknown) => unknown) | undefined;
  const sockets = new Set<Socket>(), seenNonces = new Set<string>();
  let rateStart = Date.now(), connections = 0;
  const server = createServer(socket => {
    sockets.add(socket); socket.on('close', () => sockets.delete(socket)); socket.on('error', () => socket.destroy());
    if (Date.now() - rateStart > 60000) { rateStart = Date.now(); connections = 0; }
    if (!record || !dispatch || sockets.size > 32 || ++connections > 256) { socket.destroy(); return; }
    const r = record, handler = dispatch;
    let state: 'hello' | 'proof' | 'authenticated' = 'hello', buffer = '', clientNonce = '', serverNonce = '', messages = 0;
    const decoder = new StringDecoder('utf8');
    const handshakeDeadline = setTimeout(() => socket.destroy(), 5000);
    handshakeDeadline.unref();
    socket.once('close', () => clearTimeout(handshakeDeadline));
    socket.setTimeout(5000, () => socket.destroy());
    const send = (value: unknown) => socket.write(JSON.stringify(value) + '\n');
    socket.on('data', bytes => {
      if (Date.now() >= Date.parse(r.expiresAt) || bytes.length > 16384 || Buffer.byteLength(buffer) + bytes.length > 16384) { socket.destroy(); return; }
      buffer += decoder.write(bytes);
      let index: number;
      while ((index = buffer.indexOf('\n')) >= 0) {
        if (++messages > 64) { socket.destroy(); return; }
        let message: Record<string, unknown>;
        try {
          const value: unknown = JSON.parse(buffer.slice(0, index));
          if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
          message = value as Record<string, unknown>;
        } catch { socket.destroy(); return; }
        buffer = buffer.slice(index + 1);
        if (state === 'hello') {
          if (message.type !== 'hello' || message.version !== 1 || message.profileId !== r.profileId || message.launchId !== r.launchId || typeof message.clientNonce !== 'string' || !/^[a-f0-9]{64}$/.test(message.clientNonce) || seenNonces.has(message.clientNonce) || seenNonces.size >= 16384) { socket.destroy(); return; }
          clientNonce = message.clientNonce; seenNonces.add(clientNonce);
          serverNonce = randomBytes(32).toString('hex');
          state = 'proof'; send({ type: 'challenge', serverNonce, proof: hmac(r, 'server', clientNonce, serverNonce) });
        } else if (state === 'proof') {
          if (message.type !== 'authenticate' || !validProof(message.proof, hmac(r, 'client', clientNonce, serverNonce))) { socket.destroy(); return; }
          state = 'authenticated'; clearTimeout(handshakeDeadline); send({ type: 'authenticated' });
        } else {
          // Errors are allowlisted by the dispatcher; no SQL, paths or stacks cross IPC.
          send(handler(message));
        }
      }
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(endpoint, () => { server.removeListener('error', reject); resolve(); });
  });
  server.on('error', () => { for (const socket of sockets) socket.destroy(); });
  return {
    activate(value: EndpointRecord, handler: (request: unknown) => unknown) { record = value; dispatch = handler; },
    async close() { for (const socket of sockets) socket.destroy(); await new Promise<void>(resolve => server.close(() => resolve())); },
  };
}
