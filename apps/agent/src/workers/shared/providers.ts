import type { Material } from './routes.ts';

export type Role = 'write' | 'check';
export interface Readiness {
  connected: boolean;
  cost: 'FREE' | 'INCLUDED' | 'METERED' | 'UNKNOWN';
  termsKnown: boolean;
  roles: readonly Role[];
  context: number;
}

export interface Provider {
  readonly id: string;
  inspect(): Readiness;
  // Implementations must independently revalidate the exact packet, route and cost at dispatch.
  prompt(text: string, signal: AbortSignal): Promise<string>;
}

interface Job {
  role: Role;
  context: number;
  material: Material;
}

function unavailable(state: Readiness, job: Job): string | undefined {
  if (state.connected !== true) return 'DISCONNECTED';
  if (state.cost === 'METERED') return 'PAID_DISABLED';
  if (state.cost !== 'FREE' && state.cost !== 'INCLUDED') return 'COST_UNKNOWN';
  if (job.material !== 'SYNTHETIC_PUBLIC' && state.termsKnown !== true) return 'DATA_TERMS_UNKNOWN';
  if (!state.roles.includes(job.role)) return 'ROLE_UNSUPPORTED';
  if (!Number.isSafeInteger(job.context) || job.context <= 0 ||
      !Number.isSafeInteger(state.context) || state.context < job.context) return 'CONTEXT_TOO_SMALL';
}

// Selection only. Failover requires a new document grant and packet for the selected route.
export function chooseProvider(providers: readonly Provider[], enabled: readonly string[], job: Job) {
  const blocked: { id: string; reason: string }[] = [];
  for (const id of new Set(enabled)) {
    const matches = providers.filter((provider) => provider.id === id);
    if (matches.length !== 1) {
      blocked.push({ id, reason: 'PROVIDER_UNAVAILABLE' });
      continue;
    }
    const provider = matches[0];
    try {
      const reason = unavailable(provider.inspect(), job);
      if (!reason) return { provider, blocked };
      blocked.push({ id, reason });
    } catch {
      blocked.push({ id, reason: 'INSPECTION_FAILED' });
    }
  }
  return { provider: undefined, blocked };
}
