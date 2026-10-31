import type { ChildProcessWithoutNullStreams } from 'node:child_process';

export type ServerOutputFailure =
  | 'UNVERIFIED_SERVER_GREETING'
  | 'UNEXPECTED_SERVER_STDOUT'
  | 'PRIVATE_SERVER_STDERR_LIMIT'
  | 'PRIVATE_SERVER_OUTPUT_ENDED'
  | 'PRIVATE_SERVER_IO_FAILED';

// The stdio protocol has one bounded greeting, then HTTP carries all traffic.
// Never retain stderr or pass native error messages to diagnostics.
export function observeServerOutput(
  child: ChildProcessWithoutNullStreams,
  onGreeting: (text: string) => void,
  onFailure: (code: ServerOutputFailure) => void,
): void {
  let greeting = Buffer.alloc(0);
  let greeted = false;
  let failed = false;
  let stderrBytes = 0;
  function fail(code: ServerOutputFailure): void {
    if (failed) return;
    failed = true;
    greeting = Buffer.alloc(0);
    onFailure(code);
  }
  // Keep every error listener installed after the first error and greeting.
  for (const emitter of [child, child.stdin, child.stdout, child.stderr])
    emitter.on('error', () => fail('PRIVATE_SERVER_IO_FAILED'));
  child.stdout.on('end', () => fail('PRIVATE_SERVER_OUTPUT_ENDED'));
  child.stdout.on('data', (chunk: Buffer) => {
    if (failed || chunk.length === 0) return;
    if (greeted) {
      fail('UNEXPECTED_SERVER_STDOUT');
      return;
    }
    if (greeting.length + chunk.length > 4096) {
      fail('UNVERIFIED_SERVER_GREETING');
      return;
    }
    greeting = Buffer.concat([greeting, chunk]);
    if (greeting.includes(10)) {
      greeted = true;
      const text = greeting.toString('utf8');
      greeting = Buffer.alloc(0);
      onGreeting(text);
    }
  });
  child.stderr.on('data', (chunk: Buffer) => {
    if (failed) return;
    stderrBytes += chunk.length;
    if (stderrBytes > 65536) fail('PRIVATE_SERVER_STDERR_LIMIT');
  });
}
