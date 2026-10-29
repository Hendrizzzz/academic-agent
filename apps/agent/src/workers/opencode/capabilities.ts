import { object } from './catalog.ts';
import { classifiedConfigKeys, digest } from './eligibility.ts';
import { approvedRuntime } from './identity.ts';

export function inspectCapabilities(response: unknown) {
  const api = object(response),
    components = object(api?.components),
    schemas = object(components?.schemas);
  const config = object(schemas?.['Config.InfoEncoded']),
    properties = object(config?.properties);
  if (!api || !schemas || !properties) throw new Error('UNVERIFIED_CAPABILITIES');
  const configKeys = Object.keys(properties);
  if (
    configKeys.some((key) => !classifiedConfigKeys.includes(key)) ||
    configKeys.length !== classifiedConfigKeys.length
  ) {
    throw new Error('UNVERIFIED_CONFIG');
  }
  const schemaDigest = digest(api);
  if (schemaDigest !== approvedRuntime.schemaDigest) throw new Error('UNVERIFIED_CAPABILITIES');
  const paths = object(api.paths);
  if (!paths) throw new Error('UNVERIFIED_CAPABILITIES');
  const operations = new Map<string, { method: string; path: string }>();
  for (const [path, methods] of Object.entries(paths)) {
    const declarations = object(methods);
    if (!declarations) throw new Error('UNVERIFIED_CAPABILITIES');
    for (const [method, declaration] of Object.entries(declarations)) {
      const spec = object(declaration);
      if (typeof spec?.operationId === 'string') {
        if (operations.has(spec.operationId)) throw new Error('UNVERIFIED_CAPABILITIES');
        operations.set(spec.operationId, { method: method.toUpperCase(), path });
      }
    }
  }
  const required = [
    'config.get',
    'model.list',
    'model.default',
    'provider.list',
    'agent.list',
    'session.create',
    'session.switchModel',
    'session.permission.create',
    'session.permission.reply',
    'session.interrupt',
    'session.prompt',
    'event.subscribe',
  ];
  if (!required.every((name) => operations.has(name))) throw new Error('UNVERIFIED_CAPABILITIES');
  return {
    declarationsOnly: true as const,
    configKeys,
    schemaDigest,
    operations,
    auditSchemaDeclared: ['Session.Message.ModelSelected', 'SessionStats.ModelUsage'].every(
      (name) => Object.hasOwn(schemas, name),
    ),
  };
}
