import { assertCurrentRoute, type EligibleRoute, type RouteEvidence, type RouteRequest } from './eligibility.ts';
import { promptOnRoute, type PrivateServer } from './server.ts';
import type { AuditedMessage } from './inference.ts';
import type { Provider } from '../shared/providers.ts';

export function openCodeProvider(input: {
  server: PrivateServer;
  route: EligibleRoute;
  current: () => RouteEvidence;
  dispatchRequest: RouteRequest;
  audit: (entry: { sessionId: string; messages: readonly AuditedMessage[] }) => void;
}): Provider {
  const { route, current, dispatchRequest, server, audit } = input;
  function validate() {
    assertCurrentRoute(route, current(), dispatchRequest, 'LIVE_METADATA');
  }
  return {
    id: route.id,
    inspect() {
      validate();
      // Only the coursework gate establishes that data terms have been checked.
      return { connected: true, cost: 'FREE', termsKnown: route.material === 'COURSEWORK',
        context: route.requiredContext, roles: ['write', 'check'] };
    },
    async prompt(text, signal) {
      signal.throwIfAborted();
      validate();
      const result = await promptOnRoute(server, { route, current, dispatchRequest, text, signal });
      audit({ sessionId: result.sessionId, messages: result.audit });
      signal.throwIfAborted();
      return result.text;
    },
  };
}
