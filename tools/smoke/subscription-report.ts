import { reportAuthorization } from '../../tests/fixtures/opencode/candidate-packet.ts';
import { PacketBroker, issueDocumentGrant, scopeForGrant } from '../../apps/agent/src/documents/broker.ts';
import { issueSyntheticPublicGrant } from '../../apps/agent/src/documents/grants.ts';
import type { SubscriptionProvider } from '../../apps/agent/src/workers/subscriptions/codex-adapter.ts';
import { issueSubscriptionRoute, assertSubscriptionRoute } from '../../apps/agent/src/workers/subscriptions/route.ts';
import type { BoundProvider } from '../../apps/agent/src/workers/shared/dispatch.ts';

// Development-only, fixed public fixture. No path to arbitrary assignments or school data.
export function bindReport(root: string, workId: string, provider: SubscriptionProvider): BoundProvider {
  const facts = provider.routeFacts();
  if (!facts) throw new Error('SUBSCRIPTION_NOT_VERIFIED');
  const authorization = reportAuthorization(root, workId, facts.providerId, facts.accountId, true);
  const grant = issueDocumentGrant(authorization);
  const scope = scopeForGrant(grant);
  const permission = issueSyntheticPublicGrant({
    authority: 'OWNER_AUTHORIZED_SYNTHETIC_PUBLIC', authorizationId: 'public-report',
    scope, expiresAt: authorization.expiresAt,
  });
  const route = issueSubscriptionRoute(provider, scope, permission);
  const packet = new PacketBroker({
    profileRoot: root, profileId: authorization.profileId, source: 'LIVE_METADATA',
    workOrder: id => id === workId ? grant : undefined,
    route: id => id === route.id ? { route, subscription: true } : undefined,
  }).buildPacket(workId, route.id);
  return { id: provider.id, packet, route, recheckRoute: () => assertSubscriptionRoute(route),
    inspect: () => provider.inspect(), prompt: (text, signal) => provider.prompt(text, signal) };
}
