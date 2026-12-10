// SIMULATED command-line AI used by tests/integration/provider-contract.test.ts. It imitates the output
// shape of the tool it stands in for (taken from the folder it is copied into) and behaves per the
// mode.txt / version.txt files next to it. Never a model; never contacts anything.
import { readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const style = basename(here).replace(/^fake-/, '');
const read = (name, fallback) => {
  try {
    return readFileSync(join(here, name), 'utf8').trim();
  } catch {
    return fallback;
  }
};
if (process.argv.includes('--version')) {
  process.stdout.write(`${style} ${read('version.txt', '1.2.3')}\n`);
  process.exit(0);
}
const mode = read('mode.txt', 'ok');
const chunks = [];
process.stdin.on('data', (chunk) => chunks.push(chunk));
process.stdin.on('end', () => {
  const stdin = Buffer.concat(chunks).toString('utf8');
  if (mode === 'hang') return setInterval(() => {}, 1000);
  if (mode === 'signedout') {
    if (style === 'claude') process.stdout.write(JSON.stringify({ type: 'result', is_error: true, result: 'Not logged in · Please run /login' }));
    else process.stderr.write('Error: not signed in. Please log in first.\n');
    process.exit(1);
  }
  if (mode === 'limit') {
    process.stderr.write('You have hit your usage limit. Try again later.\n');
    process.exit(1);
  }
  const leaked = Object.keys(process.env).filter((name) => /API_KEY|AUTH_TOKEN|^ANTHROPIC|^OPENAI|^GEMINI|^CODEX|NODE_OPTIONS/i.test(name));
  const answer = mode === 'garbage' ? null : `READY|args=${process.argv.slice(2).join(' ')}|leaked=${leaked.join(',')}|cwd=${process.cwd()}|stdin=${stdin.length}`;
  if (style === 'gemini') process.stdout.write(answer === null ? 'not json at all' : JSON.stringify({ response: answer, stats: {} }));
  else if (style === 'claude') process.stdout.write(answer === null ? '{"type":"result"}' : JSON.stringify({ type: 'result', is_error: false, result: answer }));
  else process.stdout.write(answer ?? '');
  process.exit(0);
});
