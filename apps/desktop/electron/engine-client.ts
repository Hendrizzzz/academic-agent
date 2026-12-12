import { randomBytes, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import type { Socket } from 'node:net';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hmac, validProof } from '../../agent/src/transport/handshake.ts';
import type { EndpointRecord } from '../../agent/src/transport/handshake.ts';

// Client half of the engine's authenticated pipe. Mutual proof: the client verifies the server
// proof BEFORE it sends its own, so a pre-bound or impostor pipe never receives the credential
// proof. Nothing here touches Electron, so the same code runs under node:test.

export class EngineClient {
  private socket: Socket;
  private buffer = '';
  private waiting = new Map<string, (message: Record<string, unknown>) => void>();
  private frames: Record<string, unknown>[] = [];
  private frameWaiter: ((frame: Record<string, unknown> | undefined) => void) | undefined;
  closed = false;
  readonly pid: number;
  readonly launchId: string;

  private constructor(socket: Socket, record: EndpointRecord) {
    this.socket = socket;
    this.pid = record.pid;
    this.launchId = record.launchId;
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => this.onData(String(chunk)));
    socket.on('close', () => this.onClose());
    socket.on('error', () => undefined);
  }

  private onData(text: string) {
    this.buffer += text;
    if (this.buffer.length > 16_000_000) return this.socket.destroy();
    let index: number;
    while ((index = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, index);
      this.buffer = this.buffer.slice(index + 1);
      let frame: Record<string, unknown>;
      try {
        frame = JSON.parse(line) as Record<string, unknown>;
      } catch {
        return this.socket.destroy();
      }
      const handler = typeof frame.id === 'string' ? this.waiting.get(frame.id) : undefined;
      if (handler) {
        this.waiting.delete(frame.id as string);
        handler(frame);
      } else if (this.frameWaiter) {
        const waiter = this.frameWaiter;
        this.frameWaiter = undefined;
        waiter(frame);
      } else this.frames.push(frame);
    }
  }

  private onClose() {
    this.closed = true;
    this.frameWaiter?.(undefined);
    for (const handler of this.waiting.values()) handler({ ok: false, error: 'ENGINE_UNAVAILABLE' });
    this.waiting.clear();
  }

  private nextFrame(timeoutMs: number): Promise<Record<string, unknown> | undefined> {
    const queued = this.frames.shift();
    if (queued) return Promise.resolve(queued);
    if (this.closed) return Promise.resolve(undefined);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.frameWaiter = undefined;
        reject(new Error('ENGINE_HANDSHAKE_TIMEOUT'));
      }, timeoutMs);
      this.frameWaiter = (frame) => {
        clearTimeout(timer);
        resolve(frame);
      };
    });
  }

  static readEndpoint(profileRoot: string): EndpointRecord {
    const path = join(profileRoot, 'endpoint.json');
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 4096) throw new Error('ENDPOINT_RECORD_INVALID');
    const record = JSON.parse(readFileSync(path, 'utf8')) as EndpointRecord;
    if (
      record.version !== 1 ||
      typeof record.endpoint !== 'string' ||
      !record.endpoint.startsWith('\\\\.\\pipe\\') ||
      !/^[a-f0-9]{64}$/.test(record.token) ||
      !(Date.parse(record.expiresAt) > Date.now())
    )
      throw new Error('ENDPOINT_RECORD_INVALID');
    return record;
  }

  static async attach(profileRoot: string, timeoutMs = 4000): Promise<EngineClient> {
    const record = EngineClient.readEndpoint(profileRoot);
    const socket = createConnection(record.endpoint);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('error', () => reject(new Error('ENGINE_UNAVAILABLE')));
    });
    const client = new EngineClient(socket, record);
    try {
      const clientNonce = randomBytes(32).toString('hex');
      socket.write(JSON.stringify({ type: 'hello', version: 1, profileId: record.profileId, launchId: record.launchId, clientNonce }) + '\n');
      const challenge = await client.nextFrame(timeoutMs);
      const serverNonce = challenge?.serverNonce;
      if (
        challenge?.type !== 'challenge' ||
        typeof serverNonce !== 'string' ||
        !/^[a-f0-9]{64}$/.test(serverNonce) ||
        !validProof(challenge.proof, hmac(record, 'server', clientNonce, serverNonce))
      )
        throw new Error('SERVER_PROOF_INVALID');
      socket.write(JSON.stringify({ type: 'authenticate', proof: hmac(record, 'client', clientNonce, serverNonce) }) + '\n');
      const done = await client.nextFrame(timeoutMs);
      if (done?.type !== 'authenticated') throw new Error('ENGINE_AUTH_REJECTED');
      return client;
    } catch (error) {
      socket.destroy();
      throw error;
    }
  }

  request(payload: Record<string, unknown>, timeoutMs = 10_000): Promise<unknown> {
    if (this.closed) return Promise.reject(new Error('ENGINE_UNAVAILABLE'));
    const id = randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(new Error('ENGINE_REQUEST_TIMEOUT'));
      }, timeoutMs);
      this.waiting.set(id, (message) => {
        clearTimeout(timer);
        if (message.ok === true) resolve(message.result);
        else reject(new Error(typeof message.error === 'string' ? message.error : 'ENGINE_ERROR'));
      });
      this.socket.write(JSON.stringify({ ...payload, id }) + '\n');
    });
  }

  // Use a dedicated authenticated connection for one import. Each acknowledgement
  // provides backpressure and keeps the next frame below the pipe's 16 KiB limit.
  async importAssignment(input: unknown) {
    const data = Buffer.from(JSON.stringify(input)).toString('base64');
    if (data.length > 144000) throw new Error('INVALID_REQUEST');
    for (let offset = 0; offset < data.length; offset += 12000) {
      const final = offset + 12000 >= data.length;
      const result = await this.request({ op: 'assignment.part', index: offset / 12000,
        data: data.slice(offset, offset + 12000), final });
      if (final) return result;
    }
    throw new Error('INVALID_REQUEST');
  }

  close() {
    this.socket.destroy();
  }
}

export interface EngineLaunch {
  readonly node: string;
  readonly entry: string;
  readonly profileRoot: string;
}

// Attach when the engine already listens; otherwise start it detached (it outlives this
// process) and attach with bounded backoff. Never starts a second engine for a live profile.
export async function ensureEngine(launch: EngineLaunch, options: { attempts?: number } = {}): Promise<{ client: EngineClient; started: boolean }> {
  try {
    if (existsSync(join(launch.profileRoot, 'endpoint.json')))
      return { client: await EngineClient.attach(launch.profileRoot), started: false };
  } catch {
    // stale or unreachable: fall through and start one
  }
  const child = spawn(launch.node, [launch.entry, '--profile-root', launch.profileRoot], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  let launchFailed = false;
  child.once('error', () => { launchFailed = true; });
  child.unref();
  let delay = 100;
  // Cold Windows profile validation can run for 60s. Do not launch duplicate
  // engines while the first one is still completing its privacy checks.
  for (let attempt = 0; attempt < (options.attempts ?? 68); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, delay));
    delay = Math.min(delay * 2, 1000);
    try {
      return { client: await EngineClient.attach(launch.profileRoot), started: true };
    } catch {
      if (launchFailed) throw new Error('ENGINE_START_FAILED');
      // A competing engine can win singleton ownership. Keep attaching to
      // its endpoint even when this launch exited first.
    }
  }
  throw new Error('ENGINE_START_TIMEOUT');
}
