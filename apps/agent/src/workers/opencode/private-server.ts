import { mkdirSync, lstatSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
import { join, isAbsolute, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { profileLocation, secureProfile } from '../../transport/profile.ts';

export interface PrivateRuntime {
  readonly profileRoot: string;
  readonly root: string;
  readonly configPath: string;
  readonly environment: Readonly<NodeJS.ProcessEnv>;
}

const ownedRuntimes = new WeakSet<PrivateRuntime>();
const ownedExecutables = new WeakMap<ExecutableIdentity, PrivateRuntime>();

// Bootstrap access is metadata-only. This config is not route eligibility and
// cannot authorize inference; complete effective-config verification comes next.
export function createPrivateRuntime(profileRoot: string): PrivateRuntime {
  const location = profileLocation(profileRoot);
  secureProfile(location.root);
  const root = join(location.root, 'opencode-runtime');
  const paths = Object.fromEntries(
    ['config', 'data', 'state', 'cache', 'home'].map((name) => [name, join(root, name)]),
  );
  for (const directory of [root, ...Object.values(paths)]) {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const stat = lstatSync(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('PROFILE_REPARSE_POINT');
  }
  const configPath = join(paths.config, 'opencode.json');
  if (!existsSync(configPath)) {
    writeFileSync(configPath, JSON.stringify({ plugins: [] }) + '\n', { flag: 'wx', mode: 0o600 });
  }
  // Also verifies the actual new runtime tree, not just the root's inheritance.
  secureProfile(location.root);
  const environment: NodeJS.ProcessEnv = {};
  for (const key of ['SystemRoot', 'WINDIR', 'SystemDrive', 'ProgramData', 'ComSpec']) {
    if (process.env[key] !== undefined) environment[key] = process.env[key];
  }
  Object.assign(environment, {
    HOME: paths.home,
    USERPROFILE: paths.home,
    APPDATA: paths.config,
    LOCALAPPDATA: paths.data,
    TEMP: paths.cache,
    TMP: paths.cache,
    XDG_CONFIG_HOME: paths.config,
    XDG_DATA_HOME: paths.data,
    XDG_STATE_HOME: paths.state,
    XDG_CACHE_HOME: paths.cache,
    OPENCODE_DB: join(paths.data, 'opencode.db'),
    OPENCODE_CONFIG: configPath,
    OPENCODE_CONFIG_DIR: paths.config,
  });
  const runtime = Object.freeze({
    profileRoot: location.root,
    root,
    configPath,
    environment: Object.freeze(environment),
  });
  ownedRuntimes.add(runtime);
  return runtime;
}

const metadataPaths = new Set([
  '/openapi.json',
  '/api/config',
  '/api/model',
  '/api/model/default',
  '/api/provider',
  '/api/agent',
  '/api/tool',
]);

export function metadataArguments(method: string, path: string): string[] {
  if (method !== 'GET' || !metadataPaths.has(path)) throw new Error('UNSAFE_METADATA_OPERATION');
  return ['api', '--standalone', method, path];
}

export interface ExecutableIdentity {
  readonly path: string;
  readonly version: '2.1.4';
  readonly sha256: string;
}

export function inspectExecutable(executable: string, runtime: PrivateRuntime): ExecutableIdentity {
  if (!ownedRuntimes.has(runtime)) throw new Error('UNOWNED_RUNTIME');
  if (!isAbsolute(executable)) throw new Error('UNVERIFIED_EXECUTABLE');
  const path = resolve(executable);
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('UNVERIFIED_EXECUTABLE');
  const sha256 = createHash('sha256').update(readFileSync(path)).digest('hex');
  const result = spawnSync(path, ['--version'], {
    env: runtime.environment,
    cwd: runtime.root,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 15000,
    maxBuffer: 4096,
  });
  if (result.error || result.status !== 0 || result.stdout.trim() !== 'opencode v2.1.4') {
    throw new Error('UNSUPPORTED_OPENCODE_VERSION');
  }
  const identity = Object.freeze({ path, version: '2.1.4' as const, sha256 });
  ownedExecutables.set(identity, runtime);
  return identity;
}

function executeMetadata(runtime: PrivateRuntime, executable: ExecutableIdentity, args: string[]) {
  if (!ownedRuntimes.has(runtime) || ownedExecutables.get(executable) !== runtime)
    throw new Error('UNOWNED_RUNTIME');
  if (
    createHash('sha256').update(readFileSync(executable.path)).digest('hex') !== executable.sha256
  ) {
    throw new Error('EXECUTABLE_DRIFT');
  }
  // A system policy source may execute code at startup. Refuse an unclassified
  // system configuration before starting even the metadata-only private server.
  if (process.env.ProgramData && existsSync(join(process.env.ProgramData, 'opencode'))) {
    throw new Error('UNVERIFIED_SYSTEM_CONFIG');
  }
  secureProfile(runtime.profileRoot);
  return spawnSync(executable.path, args, {
    env: runtime.environment,
    cwd: runtime.root,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 30000,
    maxBuffer: 16 * 1024 * 1024,
  });
}

export function readPrivateMetadata(
  runtime: PrivateRuntime,
  executable: ExecutableIdentity,
  path: string,
): unknown {
  const result = executeMetadata(runtime, executable, metadataArguments('GET', path));
  if (result.error || result.status !== 0) throw new Error('PRIVATE_METADATA_UNAVAILABLE');
  try {
    return JSON.parse(result.stdout) as unknown;
  } catch {
    throw new Error('INVALID_METADATA_RESPONSE');
  }
}

// These operations select a model in a scratch session, but never provide a
// prompt, generate, compact, shell, command, tool execution or provider sign-in.
export function selectionProbeArguments(
  kind: 'CREATE' | 'SWITCH',
  model: { providerID: string; id: string },
  sessionId?: string,
): string[] {
  if (
    !/^[A-Za-z0-9_.-]{1,96}$/.test(model.providerID) ||
    !/^[A-Za-z0-9_.:/-]{1,256}$/.test(model.id) ||
    (kind !== 'CREATE' && kind !== 'SWITCH') ||
    (kind === 'SWITCH' && (!sessionId || !/^[A-Za-z0-9_-]{1,128}$/.test(sessionId)))
  ) {
    throw new Error('UNSAFE_METADATA_OPERATION');
  }
  const path = kind === 'CREATE' ? '/api/session' : `/api/session/${sessionId}/model`;
  const body =
    kind === 'CREATE' ? { title: 'Academic Agent no-inference selection probe', model } : { model };
  return ['api', '--standalone', 'POST', path, '--data', JSON.stringify(body)];
}

export function probeModelSelection(
  runtime: PrivateRuntime,
  executable: ExecutableIdentity,
  kind: 'CREATE' | 'SWITCH',
  model: { providerID: string; id: string },
  sessionId?: string,
) {
  const result = executeMetadata(
    runtime,
    executable,
    selectionProbeArguments(kind, model, sessionId),
  );
  if (result.error) throw new Error('PRIVATE_METADATA_UNAVAILABLE');
  let response: unknown;
  try {
    response = JSON.parse(result.stdout) as unknown;
  } catch {
    response = null;
  }
  // Callers must inspect structured rejection evidence. A nonzero status alone
  // could be an unrelated auth/network failure and cannot prove catalog closure.
  return { accepted: result.status === 0, response };
}
