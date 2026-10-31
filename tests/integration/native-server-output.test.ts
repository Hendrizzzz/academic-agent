import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { observeServerOutput } from '../../apps/agent/src/workers/opencode/server-output.ts';

async function within<T>(promise: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([promise, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('NATIVE_IO_TEST_TIMEOUT')), 5000);
    })]);
  } finally { if (timer) clearTimeout(timer); }
}

function childFixture() {
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    process.stdout.write('{"url":"http://127.0.0.1:16379"}\\n');
    process.stdin.on('data', chunk => {
      if (chunk.toString() === 'extra') process.stdout.write('unexpected payload');
      if (chunk.toString() === 'stderr') process.stderr.write('s'.repeat(65537));
    });
    process.stdin.on('end', () => process.exit(0));
  `], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  const closed = new Promise<void>(resolve => child.once('close', () => resolve()));
  let greet!: (text: string) => void, fail!: (code: string) => void;
  const greeting = new Promise<string>(resolve => { greet = resolve; });
  const failure = new Promise<string>(resolve => { fail = resolve; });
  const failures: string[] = [];
  observeServerOutput(child, greet, code => { failures.push(code); fail(code); });
  return { child, greeting, failure, failures, async close() { child.stdin.end(); child.kill(); await closed; } };
}

test('native-output-retires-on-post-greeting-stdout-without-retaining-it', async () => {
  const fixture = childFixture();
  try {
    assert.equal(await within(fixture.greeting), '{"url":"http://127.0.0.1:16379"}\n');
    fixture.child.stdin.write('extra');
    assert.equal(await within(fixture.failure), 'UNEXPECTED_SERVER_STDOUT');
  } finally { await fixture.close(); }
});

test('native-output-drains-stderr-only-within-the-private-byte-budget', async () => {
  const fixture = childFixture();
  try {
    await within(fixture.greeting);
    fixture.child.stdin.write('stderr');
    assert.equal(await within(fixture.failure), 'PRIVATE_SERVER_STDERR_LIMIT');
    assert.deepEqual(fixture.failures, ['PRIVATE_SERVER_STDERR_LIMIT']);
  } finally { await fixture.close(); }
});

test('native-output-handles-repeated-child-and-all-pipe-errors-after-greeting', async () => {
  const fixture = childFixture();
  try {
    await within(fixture.greeting);
    for (const emitter of [fixture.child, fixture.child.stdin, fixture.child.stdout, fixture.child.stderr]) {
      emitter.emit('error', new Error('synthetic-sensitive-path-and-credential'));
      emitter.emit('error', new Error('second error must also have a listener'));
    }
    assert.equal(await within(fixture.failure), 'PRIVATE_SERVER_IO_FAILED');
    assert.deepEqual(fixture.failures, ['PRIVATE_SERVER_IO_FAILED']);
  } finally { await fixture.close(); }
});

test('native-output-bounds-an-incomplete-greeting-before-concatenating', async () => {
  const child = spawn(process.execPath, ['-e', "process.stdout.write('x'.repeat(4097));process.stdin.resume()"],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  const closed = new Promise<void>(resolve => child.once('close', () => resolve()));
  try {
    const failure = new Promise<string>(resolve => observeServerOutput(child, () => assert.fail('oversized greeting accepted'), resolve));
    assert.equal(await within(failure), 'UNVERIFIED_SERVER_GREETING');
  } finally { child.kill(); await closed; }
});
