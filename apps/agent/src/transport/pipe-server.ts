import { createServer } from 'node:net';
import type { Socket } from 'node:net';
import { randomBytes } from 'node:crypto';
import { StringDecoder } from 'node:string_decoder';
import { hmac, validProof } from './handshake.ts';
import type { EndpointRecord } from './handshake.ts';

export async function listenPipe(endpoint: string) {
  let record: EndpointRecord | undefined;
  let requestHandler: ((request: unknown) => unknown) | undefined;
  let retirement: (() => void) | undefined,
    expiryTimer: NodeJS.Timeout | undefined,
    retired = false;
  const sockets = new Set<Socket>(),
    seenNonces = new Set<string>();
  const retire = () => {
    if (retired) return;
    retired = true;
    for (const socket of sockets) socket.destroy();
    retirement?.();
  };
  let connectionWindowStart = Date.now(),
    connectionCount = 0;
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => socket.destroy());
    if (Date.now() - connectionWindowStart > 60000) {
      connectionWindowStart = Date.now();
      connectionCount = 0;
    }
    if (retired || !record || !requestHandler || sockets.size > 32 || ++connectionCount > 256) {
      socket.destroy();
      return;
    }
    const endpointRecord = record,
      handleRequest = requestHandler;
    let state: 'hello' | 'proof' | 'authenticated' = 'hello',
      receiveBuffer = '',
      clientNonce = '',
      serverNonce = '',
      messageCount = 0;
    const decoder = new StringDecoder('utf8');
    const handshakeDeadline = setTimeout(() => socket.destroy(), 5000);
    handshakeDeadline.unref();
    socket.once('close', () => clearTimeout(handshakeDeadline));
    socket.setTimeout(5000, () => socket.destroy());
    const send = (value: unknown) => socket.write(JSON.stringify(value) + '\n');
    socket.on('data', (bytes) => {
      if (Date.now() >= Date.parse(endpointRecord.expiresAt)) {
        retire();
        return;
      }
      if (
        retired ||
        bytes.length > 16384 ||
        Buffer.byteLength(receiveBuffer) + bytes.length > 16384
      ) {
        socket.destroy();
        return;
      }
      receiveBuffer += decoder.write(bytes);
      let newlineIndex: number;
      while ((newlineIndex = receiveBuffer.indexOf('\n')) >= 0) {
        if (Date.now() >= Date.parse(endpointRecord.expiresAt)) {
          retire();
          return;
        }
        if (retired) return;
        if (++messageCount > 64) {
          socket.destroy();
          return;
        }
        let message: Record<string, unknown>;
        try {
          const value: unknown = JSON.parse(receiveBuffer.slice(0, newlineIndex));
          if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
          message = value as Record<string, unknown>;
        } catch {
          socket.destroy();
          return;
        }
        receiveBuffer = receiveBuffer.slice(newlineIndex + 1);
        if (state === 'hello') {
          if (seenNonces.size >= 16384) {
            retire();
            return;
          }
          if (
            message.type !== 'hello' ||
            message.version !== 1 ||
            message.profileId !== endpointRecord.profileId ||
            message.launchId !== endpointRecord.launchId ||
            typeof message.clientNonce !== 'string' ||
            !/^[a-f0-9]{64}$/.test(message.clientNonce) ||
            seenNonces.has(message.clientNonce) ||
            seenNonces.size >= 16384
          ) {
            socket.destroy();
            return;
          }
          clientNonce = message.clientNonce;
          seenNonces.add(clientNonce);
          serverNonce = randomBytes(32).toString('hex');
          state = 'proof';
          send({
            type: 'challenge',
            serverNonce,
            proof: hmac(endpointRecord, 'server', clientNonce, serverNonce),
          });
        } else if (state === 'proof') {
          if (
            message.type !== 'authenticate' ||
            !validProof(message.proof, hmac(endpointRecord, 'client', clientNonce, serverNonce))
          ) {
            socket.destroy();
            return;
          }
          state = 'authenticated';
          clearTimeout(handshakeDeadline);
          send({ type: 'authenticated' });
        } else {
          // Errors are allowlisted by the dispatcher; no SQL, paths or stacks cross IPC.
          send(handleRequest(message));
        }
      }
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(endpoint, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });
  server.on('error', () => {
    for (const socket of sockets) socket.destroy();
  });
  return {
    activate(
      value: EndpointRecord,
      handleRequest: (request: unknown) => unknown,
      onRetire: () => void = () => {},
    ) {
      if (record || !Number.isFinite(Date.parse(value.expiresAt)))
        throw new Error('INVALID_ENDPOINT_RECORD');
      record = value;
      requestHandler = handleRequest;
      retirement = onRetire;
      expiryTimer = setTimeout(retire, Math.max(0, Date.parse(value.expiresAt) - Date.now()));
      expiryTimer.unref();
    },
    async close() {
      clearTimeout(expiryTimer);
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
