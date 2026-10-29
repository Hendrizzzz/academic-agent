export interface CatalogModel {
  id: string;
  providerID: string;
  enabled: boolean;
  cost: unknown[];
  capabilities: { tools: boolean; input: string[]; output: string[] };
  limit: { context: number; output: number; input?: number };
}

export function object(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null
    ? (value as Record<string, unknown>)
    : undefined;
}

function exactKeys(
  value: Record<string, unknown>,
  required: string[],
  optional: string[] = [],
): boolean {
  return (
    required.every((key) => Object.hasOwn(value, key)) &&
    Object.keys(value).every((key) => required.includes(key) || optional.includes(key))
  );
}

// The installed v2.1.4 Model.Cost tier is a selector, not a charge dimension.
// Every unknown dimension (even one claiming zero) invalidates price evidence.
export function classifyCost(value: unknown): 'FREE' | 'PAID' | 'UNKNOWN_COST' {
  if (!Array.isArray(value) || value.length === 0) return 'UNKNOWN_COST';
  let paid = false;
  for (const entry of value) {
    const tier = object(entry);
    if (!tier || !exactKeys(tier, ['input', 'output', 'cache'], ['tier'])) return 'UNKNOWN_COST';
    const cache = object(tier.cache);
    if (!cache || !exactKeys(cache, ['read', 'write'])) return 'UNKNOWN_COST';
    if (tier.tier !== undefined) {
      const selector = object(tier.tier);
      if (
        !selector ||
        !exactKeys(selector, ['type', 'size']) ||
        selector.type !== 'context' ||
        !Number.isSafeInteger(selector.size) ||
        Number(selector.size) < 0
      )
        return 'UNKNOWN_COST';
    }
    for (const charge of [tier.input, tier.output, cache.read, cache.write]) {
      if (typeof charge !== 'number' || !Number.isFinite(charge) || charge < 0)
        return 'UNKNOWN_COST';
      if (charge !== 0) paid = true;
    }
  }
  return paid ? 'PAID' : 'FREE';
}

export function modelKey(model: Pick<CatalogModel, 'providerID' | 'id'>): string {
  return `${model.providerID}/${model.id}`;
}

export function unwrap(value: unknown): unknown {
  const envelope = object(value);
  return envelope && Object.hasOwn(envelope, 'data') ? envelope.data : value;
}

export function parseCatalog(response: unknown): CatalogModel[] {
  const data = unwrap(response);
  if (!Array.isArray(data) || data.length > 100000) throw new Error('INVALID_CATALOG');
  const identities = new Set<string>();
  return data.map((value) => {
    const model = object(value);
    const capabilities = object(model?.capabilities),
      limit = object(model?.limit);
    if (
      !model ||
      typeof model.id !== 'string' ||
      !/^[A-Za-z0-9_.:/-]{1,256}$/.test(model.id) ||
      typeof model.providerID !== 'string' ||
      !/^[A-Za-z0-9_.-]{1,96}$/.test(model.providerID) ||
      typeof model.enabled !== 'boolean' ||
      !Array.isArray(model.cost) ||
      !capabilities ||
      typeof capabilities.tools !== 'boolean' ||
      !Array.isArray(capabilities.input) ||
      !capabilities.input.every((item) => typeof item === 'string') ||
      !Array.isArray(capabilities.output) ||
      !capabilities.output.every((item) => typeof item === 'string') ||
      !limit ||
      !Number.isSafeInteger(limit.context) ||
      Number(limit.context) <= 0 ||
      !Number.isSafeInteger(limit.output) ||
      Number(limit.output) <= 0
    )
      throw new Error('INVALID_CATALOG');
    const parsed: CatalogModel = {
      id: model.id,
      providerID: model.providerID,
      enabled: model.enabled,
      cost: structuredClone(model.cost),
      capabilities: {
        tools: capabilities.tools,
        input: [...capabilities.input] as string[],
        output: [...capabilities.output] as string[],
      },
      limit: { context: Number(limit.context), output: Number(limit.output) },
    };
    if (limit.input !== undefined) {
      if (!Number.isSafeInteger(limit.input) || Number(limit.input) <= 0)
        throw new Error('INVALID_CATALOG');
      parsed.limit.input = Number(limit.input);
    }
    const key = modelKey(parsed);
    if (identities.has(key)) throw new Error('INVALID_CATALOG');
    identities.add(key);
    return parsed;
  });
}
