import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve, relative, isAbsolute, sep } from 'node:path';
import { object } from './catalog.ts';
import { classifiedConfigKeys } from './identity.ts';

export const bootstrapConfigurationText = JSON.stringify({ plugins: [] }) + '\n';
const bootstrapHash = createHash('sha256').update(bootstrapConfigurationText).digest('hex');
const fingerprintName = '.generated-config.sha256';

export function configurationHash(path: string): string {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 16 * 1024 * 1024)
    throw new Error('UNVERIFIED_EXISTING_CONFIG');
  return createHash('sha256').update(readFileSync(path)).digest('hex');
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
    !mcp ||
    !emptyObject(mcp.servers) ||
    Object.keys(mcp).some((key) => !['servers', 'timeout'].includes(key)) ||
    !experimental ||
    experimental.background_compaction !== false ||
    !emptyArray(experimental.policies) ||
    !compaction ||
    compaction.auto !== false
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
    !worktree ||
    typeof worktree.directory !== 'string' ||
    !within(runtimeRoot, worktree.directory)
  )
    return false;
  const provider = object(providers[match[1]]),
    models = object(provider?.models);
  if (!provider || Object.keys(provider).some((key) => key !== 'models') || !models) return false;
  for (const model of Object.values(models)) {
    const entry = object(model);
    // Cost/modelID are used only by the explicit no-inference selection probe;
    // they cannot load packages, headers, code, credentials or external services.
    if (
      !entry ||
      Object.keys(entry).some((key) => !['disabled', 'modelID', 'cost'].includes(key)) ||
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
  return true;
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

export function assertStartupFiles(
  runtime: { root: string; configPath: string; environment: Readonly<NodeJS.ProcessEnv> },
  expectedHash: string,
): void {
  if (configurationHash(runtime.configPath) !== expectedHash)
    throw new Error('STARTUP_CONFIG_DRIFT');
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
}
