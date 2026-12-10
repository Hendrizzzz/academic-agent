import { PacketBroker, issueDocumentGrant, scopeForGrant } from '../documents/broker.ts';
import type { DocumentAuthorization, PacketManifest } from '../documents/packet.ts';
import type { SyntheticPublicGrant } from '../documents/grants.ts';
import type { RouteBlocked } from '../workers/opencode/eligibility.ts';
import type { Store } from '../store/database.ts';
import { assertCurrentProviderRoute, checkProviderRoute } from './route.ts';
import type { ProviderAdapter } from './adapters.ts';
import { recordSpend, spentMicroUsd } from './settings.ts';
import { PROVIDER_UNAVAILABLE, ProviderError } from './types.ts';
import type { ProviderRouteRequest, ProviderSettings, RouteHandle } from './types.ts';

// One provider working on one work order: the gated route, the captured packet, and the only prompt
// function a worker or reviewer ever receives. Every prompt re-detects the tool, re-runs the gate and,
// for pay-per-use, stops before the student's spending limit would be passed.

export interface ProviderSession {
  readonly providerId: string;
  readonly route: RouteHandle;
  readonly packet: PacketManifest;
  readonly source: RouteHandle['source'];
  recheckRoute(): RouteHandle | RouteBlocked;
  prompt(text: string, signal: AbortSignal): Promise<string>;
  close?(): Promise<void>;
}

export interface SessionInput {
  adapter: ProviderAdapter;
  settings: () => ProviderSettings;
  store: Store;
  profileRoot: string;
  profileId: string;
  workId: string;
  // Everything except the provider binding, which this session fills in.
  authorization: Omit<DocumentAuthorization, 'providerId' | 'accountId'>;
  requiredContext: number;
  publicSyntheticGrant?: (scope: ReturnType<typeof scopeForGrant>) => SyntheticPublicGrant;
  source?: RouteHandle['source'];
  // Output budget assumed for one answer when estimating pay-per-use cost before a call.
  outputTokenBudget?: number;
}

const OUTPUT_TOKEN_BUDGET = 8000;

export async function openSession(input: SessionInput): Promise<ProviderSession | RouteBlocked> {
  const { adapter, store } = input;
  const source = input.source ?? 'LIVE_METADATA';
  const opened = await adapter.refresh();
  const facts = () => ({ status: adapter.current(), settings: input.settings(), spentMicroUsd: spentMicroUsd(store, adapter.id) });
  const accountId = `${adapter.id}-own-sign-in`;
  const grant = issueDocumentGrant({ ...input.authorization, providerId: adapter.id, accountId });
  const scope = scopeForGrant(grant);
  const request: ProviderRouteRequest = {
    providerId: adapter.id,
    modelId: opened.version ?? 'default',
    material: input.authorization.material,
    documentScope: { ...scope },
    requiredInput: ['text'],
    requiredContext: input.requiredContext,
    ...(input.publicSyntheticGrant ? { publicSyntheticGrant: input.publicSyntheticGrant(scope) } : {}),
  };
  const route = checkProviderRoute(facts, request, source);
  if (route.status !== 'ELIGIBLE') return route;
  const broker = new PacketBroker({
    profileRoot: input.profileRoot,
    profileId: input.profileId,
    source,
    workOrder: (id) => (id === input.workId ? grant : undefined),
    route: (id) => (id === route.id ? { route, request } : undefined),
  });
  let packet: PacketManifest;
  try {
    packet = broker.buildPacket(input.workId, route.id);
  } catch (error) {
    const code = (error as Error).message;
    return { status: 'BLOCKED', reason: code === 'PACKET_CONTEXT_EXCEEDED' ? 'CONTEXT_TOO_SMALL' : code };
  }
  const recheckRoute = (): RouteHandle | RouteBlocked => {
    try {
      return assertCurrentProviderRoute(route, request, source);
    } catch (error) {
      return { status: 'WAITING_MODEL', reason: (error as Error).message };
    }
  };
  return {
    providerId: adapter.id,
    route,
    packet,
    source,
    recheckRoute,
    async prompt(text, signal) {
      const status = await adapter.refresh();
      if (status.version !== opened.version) throw new ProviderError('TOOL_VERSION_CHANGED');
      const current = recheckRoute();
      if (current.status !== 'ELIGIBLE')
        throw new ProviderError(PROVIDER_UNAVAILABLE.includes(current.reason) ? current.reason : 'PROVIDER_UNAVAILABLE');
      const paid = status.cost === 'PAY_PER_USE' ? input.settings().payPerUse[adapter.id] : undefined;
      let estimate = 0;
      if (paid) {
        // Conservative: one token per three bytes of prompt, plus a full output budget.
        const inputTokens = Math.ceil(Buffer.byteLength(text) / 3);
        estimate =
          (inputTokens * paid.inputMicroUsdPerMillionTokens + (input.outputTokenBudget ?? OUTPUT_TOKEN_BUDGET) * paid.outputMicroUsdPerMillionTokens) / 1_000_000;
        if (spentMicroUsd(store, adapter.id) + estimate > paid.limitMicroUsd) throw new ProviderError('SPENDING_LIMIT_REACHED');
      }
      const result = await adapter.send(text, signal);
      if (paid) {
        const actual = result.usage
          ? (result.usage.inputTokens * paid.inputMicroUsdPerMillionTokens + result.usage.outputTokens * paid.outputMicroUsdPerMillionTokens) / 1_000_000
          : estimate;
        recordSpend(store, adapter.id, input.workId, actual);
      }
      return result.text;
    },
  };
}
