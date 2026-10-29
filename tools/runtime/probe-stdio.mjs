// Developer-only, no-inference transport observation. No session or prompt is
// created, no account is connected, and no arbitrary stdin request is accepted.
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  createPrivateRuntime,
  inspectExecutable,
  readPrivateMetadata,
  assertStartupConfiguration,
} from '../../apps/agent/src/workers/opencode/private-server.ts';
import {
  buildConfiguration,
  writeRuntimeConfiguration,
} from '../../apps/agent/src/workers/opencode/configuration.ts';
import {
  parseCatalog,
  classifyCost,
  modelKey,
} from '../../apps/agent/src/workers/opencode/catalog.ts';

if (process.platform !== 'win32' || process.argv.length !== 3)
  throw new Error('USAGE_WINDOWS_ABSOLUTE_OPENCODE_EXECUTABLE_REQUIRED');

const root = mkdtempSync(join(tmpdir(), 'academic-stdio-probe-'));
let child;
let closed;
let forced = false;
const output = [];
const errors = [];
let outputBytes = 0;
const serverPassword = randomBytes(32).toString('base64url');
const serverUsername = 'academic-agent-private-probe';
let signalGreeting;
const greetingReady = new Promise((resolveGreeting) => {
  signalGreeting = resolveGreeting;
});

function ownsListener(port) {
  const systemRoot = process.env.SystemRoot;
  if (!systemRoot || !Number.isSafeInteger(child?.pid)) return false;
  // Native netstat avoids the slow PowerShell/CIM module startup. Inspect the
  // OS-owned PID mapping, never infer ownership merely from a successful fetch.
  const result = spawnSync(join(systemRoot, 'System32', 'netstat.exe'), ['-ano', '-p', 'tcp'], {
    windowsHide: true,
    timeout: 10000,
    encoding: 'utf8',
    maxBuffer: 1048576,
  });
  if (result.status !== 0) return false;
  const listeners = result.stdout
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/))
    .filter(
      (fields) =>
        fields.length === 5 &&
        fields[0] === 'TCP' &&
        fields[3] === 'LISTENING' &&
        fields[1].endsWith(':' + port),
    );
  return (
    listeners.length === 1 &&
    listeners[0][1] === '127.0.0.1:' + port &&
    Number(listeners[0][4]) === child.pid
  );
}

function killOwnedTree() {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  forced = true;
  // PID comes only from this probe's native spawn, never external input.
  const systemRoot = process.env.SystemRoot;
  if (!systemRoot || !Number.isSafeInteger(child.pid)) throw new Error('OWNED_TREE_UNAVAILABLE');
  const result = spawnSync(
    join(systemRoot, 'System32', 'taskkill.exe'),
    ['/PID', String(child.pid), '/T', '/F'],
    { windowsHide: true, timeout: 10000, encoding: 'utf8', maxBuffer: 65536 },
  );
  if (result.error || result.status !== 0) throw new Error('OWNED_TREE_KILL_FAILED');
}

try {
  const runtime = createPrivateRuntime(root);
  const executable = inspectExecutable(process.argv[2], runtime);
  const catalog = parseCatalog(readPrivateMetadata(runtime, executable, '/api/model'));
  const selected = catalog.find((model) => model.enabled && classifyCost(model.cost) === 'FREE');
  if (!selected) throw new Error('WAITING_MODEL');
  const workspace = join(runtime.profileRoot, 'workspaces', 'passive-transport-probe');
  mkdirSync(workspace, { recursive: true });
  writeRuntimeConfiguration(
    runtime,
    buildConfiguration({
      model: modelKey(selected),
      catalog,
      workspace,
      runtimeRoot: runtime.root,
    }),
  );
  assertStartupConfiguration(runtime);
  const help = spawnSync(executable.path, ['serve', '--help'], {
    env: runtime.environment,
    cwd: runtime.root,
    windowsHide: true,
    timeout: 15000,
    encoding: 'utf8',
    maxBuffer: 16384,
  });
  if (help.error || help.status !== 0) throw new Error('SERVE_HELP_UNAVAILABLE');
  console.log(
    JSON.stringify({
      stage: 'HELP',
      lines: help.stdout.split(/\r?\n/).filter((line) => line.trim()),
    }),
  );
  assertStartupConfiguration(runtime);
  const environment = {
    ...runtime.environment,
    OPENCODE_SERVER_PASSWORD: serverPassword,
    OPENCODE_SERVER_USERNAME: serverUsername,
  };
  child = spawn(executable.path, ['serve', '--stdio', '--hostname', '127.0.0.1', '--port', '0'], {
    env: environment,
    cwd: runtime.root,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  closed = new Promise((resolveClose, reject) => {
    child.once('error', () => reject(new Error('STDIO_SPAWN_FAILED')));
    child.once('close', (code, signal) => resolveClose({ code, signal }));
  });
  function capture(destination, chunk) {
    outputBytes += chunk.length;
    if (outputBytes > 262144) {
      killOwnedTree();
      return;
    }
    destination.push(Buffer.from(chunk));
  }
  child.stdout.on('data', (chunk) => {
    capture(output, chunk);
    if (Buffer.concat(output).includes(10)) signalGreeting();
  });
  child.stderr.on('data', (chunk) => capture(errors, chunk));
  // No request is sent. EOF is the only input after passive observation.
  await Promise.race([
    closed,
    greetingReady,
    new Promise((resolveWait) => setTimeout(resolveWait, 10000)),
  ]);
  let transport = { verifiedOwnedEphemeralLoopback: false, authenticationVerified: false };
  try {
    const greeting = JSON.parse(Buffer.concat(output).toString('utf8').trim());
    const url = new URL(greeting.url);
    const port = Number(url.port);
    if (
      url.protocol !== 'http:' ||
      url.hostname !== '127.0.0.1' ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash ||
      !Number.isSafeInteger(port) ||
      port <= 0 ||
      port === 4096 ||
      !ownsListener(port)
    )
      throw new Error('UNVERIFIED_LISTENER');
    transport.verifiedOwnedEphemeralLoopback = true;
    const authorization =
      'Basic ' + Buffer.from(serverUsername + ':' + serverPassword).toString('base64');
    const request = async (headers) => {
      const response = await fetch(new URL('/openapi.json', url), {
        method: 'GET',
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      });
      const report = {
        status: response.status,
        corsOrigin: response.headers.get('access-control-allow-origin'),
        authChallenge: response.headers.get('www-authenticate'),
      };
      await response.body?.cancel();
      return report;
    };
    const noAuth = await request({}),
      wrongAuth = await request({
        authorization: 'Basic ' + Buffer.from('wrong:wrong').toString('base64'),
      });
    const candidates = [
      ['CUSTOM_BASIC', authorization],
      ['DEFAULT_BASIC', 'Basic ' + Buffer.from('opencode:' + serverPassword).toString('base64')],
      ['BEARER', 'Bearer ' + serverPassword],
    ];
    const authentication = [];
    let acceptedAuthorization;
    for (const [method, value] of candidates) {
      const response = await request({ authorization: value });
      authentication.push({ method, ...response });
      if (response.status === 200) acceptedAuthorization = value;
    }
    const untrustedOrigin = acceptedAuthorization
      ? await request({ authorization: acceptedAuthorization, origin: 'https://untrusted.invalid' })
      : null;
    transport = {
      ...transport,
      noAuth,
      wrongAuth,
      authentication,
      untrustedOrigin,
      authenticationVerified:
        noAuth.status === 401 && wrongAuth.status === 401 && Boolean(acceptedAuthorization),
      corsNotExposedToUntrustedOrigin:
        untrustedOrigin !== null &&
        untrustedOrigin.corsOrigin !== '*' &&
        untrustedOrigin.corsOrigin !== 'https://untrusted.invalid',
    };
  } catch {
    transport.failure = 'UNVERIFIED_PRIVATE_HTTP_TRANSPORT';
  }
  child.stdin.end();
  delete environment.OPENCODE_SERVER_PASSWORD;
  delete environment.OPENCODE_SERVER_USERNAME;
  const termination = await Promise.race([
    closed,
    new Promise((resolveWait) => setTimeout(() => resolveWait(null), 3000)),
  ]);
  if (!termination) killOwnedTree();
  const final = await Promise.race([
    closed,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('OWNED_TREE_CLOSE_TIMEOUT')), 10000),
    ),
  ]);
  const sanitize = (text) =>
    text
      .replaceAll(runtime.profileRoot, '<PRIVATE>')
      .replaceAll(runtime.profileRoot.replaceAll('\\', '/'), '<PRIVATE>')
      .replaceAll(serverPassword, '[REDACTED]');
  console.log(
    JSON.stringify({
      stage: 'NO_INFERENCE_TRANSPORT_PROBE',
      version: executable.version,
      executableSha256: executable.sha256,
      stdin: 'NO_FRAMED_REQUEST_ONLY_EOF',
      http: 'OWNED_METADATA_GETS_ONLY',
      stdout: sanitize(Buffer.concat(output).toString('utf8')).slice(0, 4000),
      stderr: sanitize(Buffer.concat(errors).toString('utf8')).slice(0, 2000),
      outputBytes,
      forced,
      final,
      transport,
      note: 'Metadata authentication/CORS observation only; no worker/permission/audit proof.',
    }),
  );
} finally {
  killOwnedTree();
  if (dirname(resolve(root)) !== resolve(tmpdir()) || !root.includes('academic-stdio-probe-'))
    throw new Error('UNSAFE_PROBE_CLEANUP');
  rmSync(root, { recursive: true, force: true });
}
