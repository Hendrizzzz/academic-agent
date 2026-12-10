import { join } from 'node:path';
import type { Store } from '../store/database.ts';
import { COMMAND_PRESETS, commandPreset, customCommand, customHttp } from './adapters.ts';
import type { AdapterContext, ProviderAdapter } from './adapters.ts';
import { openCodeAdapter } from './opencode.ts';
import { lastCheck, loadSettings, readApiKey, recordCheck } from './settings.ts';
import { ProviderError } from './types.ts';
import type { ProviderSettings, ProviderStatus } from './types.ts';

// Builds the adapter for every provider the student can choose: the ready-made ones and their own
// "Other AI" entries. Which of them may run is still decided by the settings and the route gate.

export interface RegistryOptions {
  environment?: NodeJS.ProcessEnv;
  fetch?: typeof fetch;
}

export function buildAdapters(store: Store, profileRoot: string, settings: ProviderSettings = loadSettings(store), options: RegistryOptions = {}): ProviderAdapter[] {
  const context: AdapterContext = {
    workRoot: join(profileRoot, 'worker-scratch'),
    lastCheck: (id) => lastCheck(store, id),
    readApiKey: (ref) => readApiKey(profileRoot, ref),
    ...(options.environment ? { environment: options.environment } : {}),
    ...(options.fetch ? { fetch: options.fetch } : {}),
  };
  return [
    ...COMMAND_PRESETS.map((preset) => commandPreset(preset.id, context)!),
    openCodeAdapter({ profileRoot, lastCheck: context.lastCheck, ...(options.environment ? { environment: options.environment } : {}) }),
    ...settings.custom.map((custom) => (custom.kind === 'http' ? customHttp(custom, context) : customCommand(custom, context))),
  ];
}

export type ListedStatus = ProviderStatus & { enabled: boolean; position: number | null; credentialStored?: boolean; lastTested: string | null };

export async function providerStatuses(store: Store, profileRoot: string, options: RegistryOptions = {}): Promise<ListedStatus[]> {
  const settings = loadSettings(store);
  const adapters = buildAdapters(store, profileRoot, settings, options);
  const statuses = await Promise.all(adapters.map((adapter) => adapter.refresh()));
  return statuses.map((status) => {
    const position = settings.order.indexOf(status.providerId);
    const adapter = adapters.find((entry) => entry.id === status.providerId)!;
    return {
      ...status,
      enabled: position >= 0,
      position: position >= 0 ? position : null,
      lastTested: lastCheck(store, status.providerId)?.checkedAt ?? null,
      ...('credentialStored' in adapter ? { credentialStored: (adapter as { credentialStored(): boolean }).credentialStored() } : {}),
    };
  });
}

const READY = 'Reply with the single word READY and nothing else.';

// "Test the connection": the student asked for it, so one tiny prompt is sent (never coursework). A
// pay-per-use provider is only checked for reachability, so a test never costs money.
export async function testConnection(store: Store, adapter: ProviderAdapter): Promise<ProviderStatus> {
  const status = await adapter.refresh();
  const record = (result: 'CONNECTED' | 'NOT_SIGNED_IN' | 'LIMIT_REACHED' | 'FAILED', detail: string | null) =>
    recordCheck(store, adapter.id, { result, version: status.version, detail });
  if (!status.available) {
    record('FAILED', status.reason);
    return adapter.refresh();
  }
  if (adapter.kind === 'opencode') {
    // OpenCode's real check is the live free-route gate run before every request.
    record('CONNECTED', 'Credential stored; the free route is checked before every request.');
    return adapter.refresh();
  }
  if (status.cost === 'PAY_PER_USE' || status.connection === 'NOT_SIGNED_IN') {
    record(status.connection === 'NOT_SIGNED_IN' ? 'NOT_SIGNED_IN' : 'CONNECTED', null);
    return adapter.refresh();
  }
  try {
    const answer = await adapter.send(READY, AbortSignal.timeout(180_000));
    if (/\bREADY\b/i.test(answer.text)) record('CONNECTED', null);
    else record('FAILED', 'The answer was not recognized.');
  } catch (error) {
    const code = (error as Error).message;
    if (error instanceof ProviderError && code === 'PROVIDER_NOT_SIGNED_IN') record('NOT_SIGNED_IN', null);
    else if (error instanceof ProviderError && code === 'PROVIDER_LIMIT_REACHED') record('LIMIT_REACHED', null);
    else record('FAILED', /^[A-Z_]{3,64}$/.test(code) ? code : 'TEST_FAILED');
  }
  return adapter.refresh();
}
