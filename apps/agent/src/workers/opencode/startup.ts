import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve, relative, isAbsolute, sep } from 'node:path';
import { object } from './catalog.ts';
import { classifiedConfigKeys } from './identity.ts';
import { isDeepStrictEqual } from 'node:util';

// Discovery has no inference operation. Still turn off automatic work before
// even a metadata server can start; full route pins follow catalog inspection.
export const bootstrapConfigurationText =
  JSON.stringify({
    plugins: [],
    skills: [],
    commands: {},
    instructions: [],
    references: {},
    enterprise: {},
    mcp: { servers: {} },
    warming: false,
    share: 'disabled',
    update: 'disable',
    websearch: false,
    formatter: false,
    lsp: false,
    snapshots: false,
    compaction: { auto: false },
    experimental: { background_compaction: false, policies: [] },
    permissions: [{ action: '*', resource: '*', effect: 'deny' }],
    policies: [
      { action: 'tool.use', resource: '*', effect: 'deny' },
      { action: 'integration.use', resource: '*', effect: 'deny' },
    ],
  }) + '\n';
const bootstrapHash = createHash('sha256').update(bootstrapConfigurationText).digest('hex');
const legacyBootstrapHash = createHash('sha256').update('{"plugins":[]}\n').digest('hex');
const fingerprintName = '.generated-config.sha256';

export function configurationHash(path: string): string {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 16 * 1024 * 1024)
    throw new Error('UNVERIFIED_EXISTING_CONFIG');
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

export function isLegacyBootstrapConfiguration(path: string): boolean {
  return configurationHash(path) === legacyBootstrapHash;
}

function emptyArray(value: unknown): boolean {
  return Array.isArray(value) && value.length === 0;
}
function emptyObject(value: unknown): boolean {
  const record = object(value);
  return Boolean(record && Object.keys(record).length === 0);
}
function within(root: string, path: string): boolean {
  const suffix = relative(resolve(root), resolve(path));
  return suffix !== '' && suffix !== '..' && !suffix.startsWith('..' + sep) && !isAbsolute(suffix);
}

// Startup code/egress safety is separate from model eligibility or effective
// policy proof. Only bootstrap or engine-generated, fingerprinted data is read.
export function safeGeneratedConfiguration(value: unknown, runtimeRoot: string): boolean {
  const config = object(value);
  if (
    !config ||
    Object.keys(config).length !== classifiedConfigKeys.length ||
    Object.keys(config).some((key) => !classifiedConfigKeys.includes(key)) ||
    config.$schema !== '' ||
    config.shell !== '' ||
    config.warming !== false ||
    config.share !== 'disabled' ||
    config.update !== 'disable' ||
    config.websearch !== false ||
    config.formatter !== false ||
    config.lsp !== false ||
    config.snapshots !== false ||
    config.default_agent !== 'academic' ||
    config.username !== 'Academic Agent' ||
    !isDeepStrictEqual(config.watcher, { ignore: ['**/*'] }) ||
    !isDeepStrictEqual(config.media, {
      image: { auto_resize: false, max_width: 4096, max_height: 4096, max_base64_bytes: 8388608 },
    }) ||
    !isDeepStrictEqual(config.tool_output, { max_lines: 5000, max_bytes: 1048576 }) ||
    !emptyArray(config.plugins) ||
    !emptyArray(config.skills) ||
    !emptyArray(config.instructions) ||
    !emptyObject(config.commands) ||
    !emptyObject(config.references) ||
    !emptyObject(config.enterprise)
  )
    return false;
  const mcp = object(config.mcp),
    experimental = object(config.experimental),
    compaction = object(config.compaction);
  if (
    !isDeepStrictEqual(mcp, {
      servers: {},
      timeout: { startup: 1000, catalog: 1000, execution: 1000 },
    }) ||
    !isDeepStrictEqual(experimental, {
      portable_shell_scanner: false,
      todo: false,
      background_compaction: false,
      subagent_depth: 2,
      location_idle_timeout: false,
      policies: [],
    }) ||
    !isDeepStrictEqual(compaction, { auto: false, keep: { tokens: 0 }, buffer: 0 })
  )
    return false;
  const match = typeof config.model === 'string' && /^([^/#]+)\/([^#]+)$/.exec(config.model);
  const providers = object(config.providers),
    agents = object(config.agents),
    worktree = object(config.worktree);
  if (
    !match ||
    !providers ||
    Object.keys(providers).length !== 1 ||
    !Object.hasOwn(providers, match[1]) ||
    !agents ||
    !isDeepStrictEqual(worktree, { directory: join(runtimeRoot, 'disabled-worktrees') })
  )
    return false;
  const provider = object(providers[match[1]]),
    models = object(provider?.models);
  if (!provider || Object.keys(provider).some((key) => key !== 'models') || !models) return false;
  for (const model of Object.values(models)) {
    const entry = object(model);
    // Product startup cannot alias a model or override provider price metadata.
    if (
      !entry ||
      Object.keys(entry).length !== 1 ||
      !Object.hasOwn(entry, 'disabled') ||
      typeof entry.disabled !== 'boolean'
    )
      return false;
  }
  for (const agent of Object.values(agents)) {
    const entry = object(agent);
    if (
      !entry ||
      entry.model !== config.model ||
      Object.keys(entry).some(
        (key) => !['model', 'disabled', 'permissions', 'mode', 'hidden', 'steps'].includes(key),
      )
    )
      return false;
  }
  if (!Array.isArray(config.policies) || !Array.isArray(config.permissions)) return false;
  for (const action of ['provider.use', 'tool.use', 'integration.use']) {
    if (
      !config.policies.some((value) => {
        const rule = object(value);
        return rule?.action === action && rule.resource === '*' && rule.effect === 'deny';
      })
    )
      return false;
  }
  for (const value of config.policies) {
    const rule = object(value);
    if (
      !rule ||
      !['provider.use', 'tool.use', 'integration.use'].includes(String(rule.action)) ||
      !['allow', 'deny'].includes(String(rule.effect))
    )
      return false;
    if (rule.effect === 'deny') continue;
    if (rule.action === 'integration.use') return false;
    if (rule.action === 'provider.use') {
      if (rule.resource !== match[1]) return false;
      continue;
    }
    if (rule.resource === 'task:general' || rule.resource === 'task:explore') continue;
    const resource =
      typeof rule.resource === 'string' && /^(?:read|write|edit):(.+)\/\*\*$/.exec(rule.resource);
    if (
      !resource ||
      /[*?{}\[\]]/.test(resource[1]) ||
      !within(join(dirname(runtimeRoot), 'workspaces'), resource[1])
    )
      return false;
  }
  const selected = object(models[match[2]]);
  if (selected?.disabled !== false) return false;
  const workspaceRule = config.policies
    .map(object)
    .find(
      (rule) =>
        rule?.effect === 'allow' &&
        rule.action === 'tool.use' &&
        typeof rule.resource === 'string' &&
        rule.resource.startsWith('read:'),
    );
  const workspaceMatch =
    typeof workspaceRule?.resource === 'string' && /^read:(.+)\/\*\*$/.exec(workspaceRule.resource);
  if (!workspaceMatch || !within(join(dirname(runtimeRoot), 'workspaces'), workspaceMatch[1]))
    return false;
  const workspace = resolve(workspaceMatch[1]).replaceAll('\\', '/');
  const normalizedRoot = resolve(runtimeRoot).replaceAll('\\', '/');
  const policies = [
    { action: 'provider.use', resource: '*', effect: 'deny' },
    { action: 'provider.use', resource: match[1], effect: 'allow' },
    { action: 'integration.use', resource: '*', effect: 'deny' },
    { action: 'tool.use', resource: '*', effect: 'deny' },
  ];
  const permissions = [{ action: '*', resource: '*', effect: 'deny' }];
  for (const action of ['read', 'write', 'edit']) {
    policies.push(
      { action: 'tool.use', resource: `${action}:${workspace}/**`, effect: 'allow' },
      { action: 'tool.use', resource: `${action}:${normalizedRoot}/**`, effect: 'deny' },
    );
    permissions.push(
      { action, resource: `${workspace}/**`, effect: 'allow' },
      { action, resource: `${normalizedRoot}/**`, effect: 'deny' },
    );
  }
  for (const name of ['general', 'explore']) {
    policies.push({ action: 'tool.use', resource: `task:${name}`, effect: 'allow' });
    permissions.push({ action: 'task', resource: name, effect: 'allow' });
  }
  const expectedAgents = Object.fromEntries(
    ['academic', 'build', 'general', 'explore', 'title', 'summary', 'compaction'].map((name) => [
      name,
      {
        model: config.model,
        disabled: false,
        permissions,
        mode:
          name === 'academic' || name === 'build'
            ? 'primary'
            : name === 'general' || name === 'explore'
              ? 'subagent'
              : 'all',
        hidden: ['title', 'summary', 'compaction'].includes(name),
        steps: 64,
      },
    ]),
  );
  return (
    isDeepStrictEqual(config.policies, policies) &&
    isDeepStrictEqual(config.permissions, permissions) &&
    isDeepStrictEqual(agents, expectedAgents)
  );
}

export function trustedConfigurationHash(root: string, configPath: string): string {
  const actual = configurationHash(configPath);
  if (actual === bootstrapHash) return actual;
  try {
    const fingerprint = join(root, fingerprintName),
      stat = lstatSync(fingerprint);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size !== 65) throw new Error();
    const expected = readFileSync(fingerprint, 'utf8');
    if (
      !/^[a-f0-9]{64}\n$/.test(expected) ||
      expected.trim() !== actual ||
      !safeGeneratedConfiguration(JSON.parse(readFileSync(configPath, 'utf8')), root)
    )
      throw new Error();
  } catch {
    throw new Error('UNVERIFIED_EXISTING_CONFIG');
  }
  return actual;
}

function present(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw new Error('UNVERIFIED_ANCESTOR_CONFIG');
  }
}

// The runtime's own credential store must come only from onboarding (an injected,
// DPAPI-held key). A pre-existing OpenCode auth store in the private data tree is a
// copied or foreign credential and is refused before any native launch.
export function assertNoRuntimeAuthentication(runtime: {
  environment: Readonly<NodeJS.ProcessEnv>;
}): void {
  const data = runtime.environment.XDG_DATA_HOME;
  if (!data) throw new Error('UNVERIFIED_RUNTIME_AUTH');
  for (const directory of [data, join(data, 'opencode')])
    for (const name of ['auth.json', 'mcp-auth.json'])
      if (present(join(directory, name))) throw new Error('UNVERIFIED_RUNTIME_AUTH');
}

export function assertStartupFiles(
  runtime: { root: string; configPath: string; environment: Readonly<NodeJS.ProcessEnv> },
  expectedHash: string,
): void {
  if (configurationHash(runtime.configPath) !== expectedHash)
    throw new Error('STARTUP_CONFIG_DRIFT');
  const home = runtime.environment.HOME;
  if (!home || resolve(home) !== resolve(join(runtime.root, 'home')) ||
    ['.agents', '.claude'].some(name => present(join(home, name))))
    throw new Error('UNVERIFIED_HOME_CONFIG');
  const configDirectory = dirname(runtime.configPath);
  if (readdirSync(configDirectory).some((name) => name !== 'opencode.json'))
    throw new Error('UNVERIFIED_CONFIG_DIRECTORY');
  for (let parent = runtime.root; ; parent = dirname(parent)) {
    if (
      ['opencode.json', 'opencode.jsonc', '.opencode'].some((name) => present(join(parent, name)))
    )
      throw new Error('UNVERIFIED_ANCESTOR_CONFIG');
    if (parent === dirname(parent)) break;
  }
  if (runtime.environment.ProgramData && present(join(runtime.environment.ProgramData, 'opencode')))
    throw new Error('UNVERIFIED_SYSTEM_CONFIG');
  assertNoRuntimeAuthentication(runtime);
}
