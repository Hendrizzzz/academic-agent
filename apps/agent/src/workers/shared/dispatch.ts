import type { Preferences } from '../../../../../packages/contracts/src/intake.ts';
import { prepareArtifact, type PrepareRequest, type PrepareOutcome } from '../../artifacts/pipeline.ts';
import { createModelReviewer } from '../../artifacts/model-reviewer.ts';
import { readPacket } from '../../documents/broker.ts';
import { chooseProvider, type Provider, type Role } from './providers.ts';
import { createSectionWorker } from './section-worker.ts';

type Job = Omit<PrepareRequest, 'packet' | 'route' | 'recheckRoute' | 'worker' | 'reviewer'>;
type Choice = Pick<Preferences, 'providers' | 'writer' | 'reviewer'>;
export interface BoundProvider extends Provider, Pick<PrepareRequest, 'packet' | 'route' | 'recheckRoute'> {}

function order(choice: Choice, role: Role) {
  const preferred = role === 'write' ? choice.writer : choice.reviewer;
  const ids = new Set(choice.providers);
  if (!ids.delete(preferred)) return [...ids];
  return [preferred, ...ids];
}

// Only the engine supplies bindings. Never retarget a captured packet to another
// provider. An alternate route needs its own current grant over the same sources.
export async function dispatchWork(job: Job, bindings: readonly BoundProvider[], choices: () => Choice): Promise<PrepareOutcome> {
  const { store, workId } = job;
  const work = store.getWork(workId);
  if (!work || work.requirement_revision_id !== job.plan.requirementRevisionId ||
      job.criteria.requirementRevisionId !== work.requirement_revision_id) throw new Error('REVISION_SCOPE');
  if (!['WAITING_MODEL', 'RETRYING', 'READY_TO_PREPARE'].includes(work.state)) throw new Error('INVALID_TRANSITION');
  const source = job.packetSource ?? 'LIVE_METADATA';
  let original: string | undefined;
  function current(binding: BoundProvider, role: Role) {
    const { route, packet } = binding;
    const enabled = choices().providers;
    if (!enabled.includes(binding.id) || bindings.filter(b => b.id === binding.id).length !== 1) return false;
    const scope = packet.documentScope;
    if (packet.workOrderId !== workId || scope.profileId !== store.profileId ||
        scope.projectId !== work!.project_id || scope.requirementRevisionId !== job.plan.requirementRevisionId ||
        packet.routeId !== route.id || route.source !== source || route.documentScope.documentDigest !== packet.grantDigest)
      return false;
    try {
      if (binding.recheckRoute() !== route || !chooseProvider([binding], enabled, {
        role, context: route.requiredContext, material: route.material,
      }).provider) return false;
      readPacket(packet, source);
      const identity = JSON.stringify([route.material, packet.documents, packet.exclusions]);
      if (original && original !== identity) return false;
      original = identity;
      return true;
    } catch { return false; }
  }
  const prompt = (binding: BoundProvider, role: Role) => async (text: string, signal: AbortSignal) => {
    signal.throwIfAborted();
    if (!current(binding, role)) throw new Error('ROUTE_NOT_CURRENT');
    if (Buffer.byteLength(text) > binding.route.requiredContext) throw new Error('CONTEXT_TOO_SMALL');
    return binding.prompt(text, signal);
  };
  for (const id of order(choices(), 'write')) {
    const writer = bindings.find(b => b.id === id);
    if (!writer || !current(writer, 'write')) continue;
    const outcome = await prepareArtifact({
      ...job, route: writer.route, packet: writer.packet,
      recheckRoute: () => current(writer, 'write') ? writer.route : { status: 'WAITING_MODEL', reason: 'ROUTE_NOT_CURRENT' },
      worker: createSectionWorker({ packet: writer.packet, prompt: prompt(writer, 'write') }),
      reviewer: async input => {
        for (const reviewerId of order(choices(), 'check')) {
          const reviewer = bindings.find(b => b.id === reviewerId);
          if (!reviewer || !current(reviewer, 'check')) continue;
          const findings = await createModelReviewer({
            identity: reviewer.route.providerId + '/' + reviewer.route.modelId, prompt: prompt(reviewer, 'check'),
          })(input);
          if (findings.length) return findings;
        }
        return [];
      },
    });
    if (outcome.status === 'WORKER_FAILED') {
      store.park(outcome.fence, outcome.code, 'RETRY_WITH_VERIFIED_PROVIDER');
    } else if (outcome.status !== 'WAITING_MODEL') {
      return outcome;
    }
  }
  const state = store.getWork(workId)?.state;
  if (state === 'READY_TO_PREPARE' || state === 'RETRYING')
    store.transaction(() => store.waitForProvider(workId));
  return { status: 'WAITING_MODEL', reason: store.getWork(workId)?.reason ?? 'NO_VERIFIED_PROVIDER' };
}
