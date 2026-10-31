import { TextDecoder } from 'node:util';

// Wire framing only. Native data is untrusted until the controller validates
// the pinned V2 schema, attempt/session tree, identities and ordered audit.
export interface NativeEventFrame {
  event: string;
  id?: string;
  data: unknown;
}

export class NativeEventDecoder {
  private readonly decoder = new TextDecoder('utf-8', { fatal: true });
  private readonly maximumFrameBytes: number;
  private buffer = '';
  private partialLineBytes = 0;
  private frameBytes = 0;
  private event: string | undefined;
  private id: string | undefined;
  private data: string[] = [];

  constructor(maximumFrameBytes: number) {
    if (!Number.isSafeInteger(maximumFrameBytes) || maximumFrameBytes <= 0)
      throw new Error('INVALID_EVENT_LIMIT');
    this.maximumFrameBytes = maximumFrameBytes;
  }

  push(chunk: Uint8Array): NativeEventFrame[] {
    let decoded: string;
    try {
      decoded = this.decoder.decode(chunk, { stream: true });
    } catch {
      throw new Error('INVALID_NATIVE_EVENT');
    }
    const frames: NativeEventFrame[] = [];
    let offset = 0;
    for (;;) {
      // Search only newly decoded text. Rescanning/counting the accumulated
      // partial line on every tiny chunk makes a valid frame quadratic.
      const newline = decoded.indexOf('\n', offset);
      const fragment = decoded.slice(offset, newline < 0 ? undefined : newline);
      this.buffer += fragment;
      this.partialLineBytes += Buffer.byteLength(fragment);
      if (newline < 0) break;
      const rawLine = this.buffer;
      this.buffer = '';
      this.frameBytes += this.partialLineBytes + 1;
      this.partialLineBytes = 0;
      offset = newline + 1;
      this.checkLimit(false);
      const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
      if (line.includes('\r') || line.includes('\0')) throw new Error('INVALID_NATIVE_EVENT');
      if (line === '') {
        if (this.data.length > 0) {
          const event = this.event ?? 'message';
          if (event === 'effect/http-api/stream/failure')
            throw new Error('NATIVE_EVENT_STREAM_FAILED');
          let data: unknown;
          try {
            data = JSON.parse(this.data.join('\n')) as unknown;
          } catch {
            throw new Error('INVALID_NATIVE_EVENT');
          }
          frames.push({ event, ...(this.id !== undefined ? { id: this.id } : {}), data });
        } else if (this.event !== undefined || this.id !== undefined)
          throw new Error('INVALID_NATIVE_EVENT');
        this.event = undefined;
        this.id = undefined;
        this.data = [];
        this.frameBytes = 0;
        continue;
      }
      if (line.startsWith(':')) continue;
      const colon = line.indexOf(':'),
        field = colon < 0 ? line : line.slice(0, colon);
      const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '');
      if (field === 'data') this.data.push(value);
      else if (field === 'event') {
        if (this.event !== undefined || !/^[A-Za-z0-9_.:/-]{1,128}$/.test(value))
          throw new Error('INVALID_NATIVE_EVENT');
        this.event = value;
      } else if (field === 'id') {
        if (this.id !== undefined || value.length > 256 || /[\x00-\x1f\x7f]/.test(value))
          throw new Error('INVALID_NATIVE_EVENT');
        this.id = value;
      } else if (field !== 'retry' || !/^\d{1,5}$/.test(value))
        throw new Error('INVALID_NATIVE_EVENT');
    }
    this.checkLimit();
    return frames;
  }

  private checkLimit(includePartialLine = true): void {
    if (
      this.frameBytes + (includePartialLine ? this.partialLineBytes : 0) >
      this.maximumFrameBytes
    )
      throw new Error('EVENT_FRAME_TOO_LARGE');
  }

  finish(): void {
    try {
      this.buffer += this.decoder.decode();
    } catch {
      throw new Error('INVALID_NATIVE_EVENT');
    }
    if (
      this.buffer ||
      this.frameBytes ||
      this.data.length ||
      this.event !== undefined ||
      this.id !== undefined
    )
      throw new Error('INCOMPLETE_NATIVE_EVENT');
  }
}
