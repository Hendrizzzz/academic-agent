import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { NativeEventDecoder } from '../../apps/agent/src/workers/opencode/events.ts';

test('native-event-framing-preserves-split-utf8-crlf-and-multiline-json', () => {
  const decoder = new NativeEventDecoder(10000);
  const source = Buffer.from(
    ': heartbeat\r\n\r\nid: event-1\r\nevent: session.created\r\ndata: {"name":"日本語",\r\ndata: "value":1}\r\n\r\n',
  );
  const frames = [];
  for (const byte of source) frames.push(...decoder.push(Buffer.from([byte])));
  decoder.finish();
  assert.deepEqual(frames, [
    { event: 'session.created', id: 'event-1', data: { name: '日本語', value: 1 } },
  ]);
});

test('native-event-limits-apply-per-frame-without-a-global-stream-cap', () => {
  const frame = 'event: tick\ndata: {"n":1}\n\n';
  const decoder = new NativeEventDecoder(Buffer.byteLength(frame));
  assert.equal(decoder.push(Buffer.from(frame.repeat(1000))).length, 1000);
  decoder.finish();
  assert.throws(
    () => new NativeEventDecoder(20).push(Buffer.from('data: ' + 'x'.repeat(100))),
    /EVENT_FRAME_TOO_LARGE/,
  );
  assert.throws(() => new NativeEventDecoder(0), /INVALID_EVENT_LIMIT/);
});

test('native-event-ambiguity-invalid-encoding-and-incomplete-frames-fail', () => {
  for (const source of [
    'event: a\nevent: b\ndata: {}\n\n',
    'id: a\nid: b\ndata: {}\n\n',
    'unknown: x\ndata: {}\n\n',
    'event: x\ndata: not-json\n\n',
    'event: x\ndata: {}\rhidden\n\n',
  ])
    assert.throws(
      () => new NativeEventDecoder(1000).push(Buffer.from(source)),
      /INVALID_NATIVE_EVENT/,
    );
  assert.throws(
    () => new NativeEventDecoder(1000).push(Buffer.from([0xff])),
    /INVALID_NATIVE_EVENT/,
  );
  const incomplete = new NativeEventDecoder(1000);
  incomplete.push(Buffer.from('data: {}\n'));
  assert.throws(() => incomplete.finish(), /INCOMPLETE_NATIVE_EVENT/);
});

test('native-effect-failure-frame-cannot-be-worker-progress', () => {
  assert.throws(
    () =>
      new NativeEventDecoder(1000).push(
        Buffer.from('event: effect/http-api/stream/failure\ndata: []\n\n'),
      ),
    /NATIVE_EVENT_STREAM_FAILED/,
  );
});

test('fragmented-native-frame-finishes-within-the-stream-idle-budget', () => {
  const moduleURL = new URL('../../apps/agent/src/workers/opencode/events.ts', import.meta.url).href;
  const result = spawnSync(process.execPath, ['--input-type=module', '-'], {
    input: `
      import { NativeEventDecoder } from ${JSON.stringify(moduleURL)};
      const payload = 'z'.repeat(4 * 1024 * 1024);
      const wire = Buffer.from('data: ' + JSON.stringify({ payload }) + '\\n\\n');
      const decoder = new NativeEventDecoder(wire.length);
      let frames = [];
      for (let offset = 0; offset < wire.length; offset += 16)
        frames.push(...decoder.push(wire.subarray(offset, offset + 16)));
      decoder.finish();
      console.log(JSON.stringify({ frames: frames.length, bytes: frames[0]?.data.payload.length }));
    `,
    encoding: 'utf8', timeout: 10000, windowsHide: true, maxBuffer: 4096,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { frames: 1, bytes: 4 * 1024 * 1024 });
});
