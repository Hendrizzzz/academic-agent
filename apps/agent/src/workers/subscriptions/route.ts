import { createHash, randomUUID } from 'node:crypto';
import { copyDocumentScope, publicGrantDigest, type DocumentScope, type SyntheticPublicGrant } from '../../documents/grants.ts';
import type { EligibleRoute } from '../shared/routes.ts';
import type { SubscriptionProvider } from './codex-adapter.ts';

const issued = new WeakMap<EligibleRoute, { provider: SubscriptionProvider; grant: SyntheticPublicGrant }>();

// The broker accepts only engine-issued, in-memory handles. This route can
// never be used for coursework, even when a user enables the same provider.
export function issueSubscriptionRoute(provider: SubscriptionProvider, scope: DocumentScope, grant: SyntheticPublicGrant) {
  const documentScope = copyDocumentScope(scope);
  const grantDigest = publicGrantDigest(grant, documentScope);
  const facts = provider.routeFacts();
  const status = provider.inspect();
  if (!facts || !grantDigest || facts.providerId !== 'codex' || status.cost !== 'INCLUDED' ||
      !status.connected || !Number.isSafeInteger(status.context) || status.context <= 0)
    throw new Error('SUBSCRIPTION_NOT_VERIFIED');
  const requestDigest = createHash('sha256').update(JSON.stringify([documentScope, grantDigest,
    facts.accountId, facts.modelId, facts.configDigest, status.context])).digest('hex');
  const route: EligibleRoute = Object.freeze({
    ...facts, id: randomUUID(), status: 'ELIGIBLE', source: 'LIVE_METADATA',
    material: 'SYNTHETIC_PUBLIC', grantDigest, documentScope, requestDigest,
    requiredInput: Object.freeze(['text']), requiredContext: status.context,
  });
  issued.set(route, { provider, grant });
  return assertSubscriptionRoute(route);
}

export function assertSubscriptionRoute(route: EligibleRoute) {
  const binding = issued.get(route);
  const facts = binding?.provider.routeFacts();
  if (!binding || !facts || route.material !== 'SYNTHETIC_PUBLIC' || route.source !== 'LIVE_METADATA' ||
      !(Date.parse(route.expiresAt) > Date.now()) ||
      publicGrantDigest(binding.grant, route.documentScope) !== route.grantDigest ||
      binding.provider.inspect().cost !== 'INCLUDED' ||
      facts.providerId !== route.providerId || facts.accountId !== route.accountId ||
      facts.modelId !== route.modelId || facts.configDigest !== route.configDigest ||
      facts.executableHash !== route.executableHash || facts.catalogDigest !== route.catalogDigest)
    throw new Error('SUBSCRIPTION_NOT_VERIFIED');
  return route;
}
