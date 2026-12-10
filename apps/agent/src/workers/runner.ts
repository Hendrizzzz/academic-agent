import { readPacket } from '../documents/broker.ts';
import type { PacketDocument, PacketManifest } from '../documents/packet.ts';
import { candidateContextFromPacket } from '../documents/candidate-context.ts';
import { candidateStore, commitSection, loadCandidate } from '../documents/candidate-io.ts';
import type { RouteBlocked } from './opencode/eligibility.ts';
import type { RouteHandle } from '../providers/types.ts';
import { PROVIDER_UNAVAILABLE } from '../providers/types.ts';
import type { Store } from '../store/database.ts';
import type { AttemptFence } from '../../../../packages/contracts/src/index.ts';
import type { ReferencesDocument } from '../../../../packages/contracts/src/candidate.ts';

// Durable, engine-driven section runner. The worker is a port that returns text for
// ONE outline section; it holds no file handle, tool or credential. Every durable
// effect passes the M1-01 attempt CAS first (store.guard), so a stale or taken-over
// attempt can never commit candidate bytes or write a checkpoint. Worker output is an
// untrusted candidate: only candidate-io's trusted parser/validator can accept it.

export interface SectionRequest {
  readonly sectionId: string;
  readonly title: string;
  readonly documents: readonly PacketDocument[];
  // Already-accepted content, so a fresh session resumes without rewriting it.
  readonly completedContent: string;
  // References already accepted for this candidate (the next commit replaces the whole document).
  readonly completedReferences: ReferencesDocument;
  // Why the previous answer for this section was rejected, so the retry can correct it.
  readonly correction?: string;
  readonly signal: AbortSignal;
}

export interface SectionWorker {
  generateSection(request: SectionRequest): Promise<{ markdown: string; references: ReferencesDocument }>;
}

export type RunOutcome =
  | { status: 'CANDIDATE_COMPLETE'; fence: AttemptFence; completedSectionIds: string[] }
  | { status: 'WAITING_MODEL'; reason: string }
  | { status: 'STALE_ATTEMPT'; fence: AttemptFence; completedSectionIds: string[] }
  | { status: 'WORKER_FAILED'; fence: AttemptFence; sectionId: string; code: string; completedSectionIds: string[] };

export interface RunRequest {
  store: Store;
  profileRoot: string;
  workId: string;
  route: RouteHandle;
  // Re-evaluated before claim and before every dispatch (expiry, drift, account).
  recheckRoute: () => RouteHandle | RouteBlocked;
  packet: PacketManifest;
  packetSource?: PacketManifest['source'];
  plan: {
    requirementRevisionId: string;
    outline: readonly { id: string; title: string }[];
  };
  worker: SectionWorker;
  sectionAttempts?: number;
  sectionTimeoutMs?: number;
  // Outside cancellation (pause, abort, takeover): stops the in-flight call and its process at once.
  signal?: AbortSignal;
}

function currentRoute(request: RunRequest): RouteHandle | undefined {
  const current = request.recheckRoute();
  if (
    current.status !== 'ELIGIBLE' ||
    current.id !== request.route.id ||
    request.packet.routeId !== current.id ||
    !(Date.parse(current.expiresAt) > Date.now())
  )
    return undefined;
  return current;
}

export async function runCandidate(request: RunRequest): Promise<RunOutcome> {
  const source = request.packetSource ?? 'LIVE_METADATA';
  // Nothing durable is claimed until the route and packet qualify right now.
  if (!currentRoute(request)) return { status: 'WAITING_MODEL', reason: 'ROUTE_NOT_CURRENT' };
  if (request.packet.workOrderId !== request.workId) throw new Error('PACKET_WORK_ORDER_MISMATCH');
  const context = candidateContextFromPacket(request.packet, request.plan, source);
  const documents = readPacket(request.packet, source);
  const fence = request.store.beginAttempt(request.workId);
  const files = candidateStore(request.profileRoot, request.workId);
  const completed = (): string[] => [...(loadCandidate(files, context)?.completedSectionIds ?? [])];
  const attempts = request.sectionAttempts ?? 3;
  const timeoutMs = request.sectionTimeoutMs ?? 10 * 60 * 1000;
  for (const section of context.outline) {
    if (completed().includes(section.id)) continue;
    let accepted = false;
    let lastCode = 'WORKER_OUTPUT_REJECTED';
    let correction: string | undefined;
    for (let attempt = 1; attempt <= attempts && !accepted; attempt++) {
      try {
        request.store.guard(fence);
      } catch {
        return { status: 'STALE_ATTEMPT', fence, completedSectionIds: completed() };
      }
      if (!currentRoute(request)) {
        request.store.event(fence, { type: 'ROUTE_NOT_CURRENT', sectionId: section.id });
        // Release the attempt: completed sections stay checkpointed for the next claim.
        request.store.park(fence, 'ROUTE_NOT_CURRENT', 'REFRESH_ROUTE_AND_RESUME');
        return { status: 'WAITING_MODEL', reason: 'ROUTE_NOT_CURRENT' };
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const cancel = () => controller.abort();
      request.signal?.addEventListener('abort', cancel, { once: true });
      if (request.signal?.aborted) controller.abort();
      let produced: { markdown: string; references: ReferencesDocument } | undefined;
      try {
        produced = await request.worker.generateSection({
          sectionId: section.id,
          title: section.title,
          documents,
          completedContent: loadCandidate(files, context)?.content ?? '',
          completedReferences: loadCandidate(files, context)?.references ?? { schemaVersion: 1, references: [] },
          ...(correction ? { correction } : {}),
          signal: controller.signal,
        });
      } catch (error) {
        const message = (error as Error).message;
        lastCode = controller.signal.aborted ? 'WORKER_TIMEOUT' : /^[A-Z_]{3,64}$/.test(message) ? message : 'WORKER_ERROR';
      } finally {
        clearTimeout(timer);
        request.signal?.removeEventListener('abort', cancel);
      }
      // The attempt may have been fenced (takeover, restart) while the worker ran.
      try {
        request.store.guard(fence);
      } catch {
        return { status: 'STALE_ATTEMPT', fence, completedSectionIds: completed() };
      }
      // The job was cancelled (engine stopping, student paused): a reply that arrives anyway is ignored,
      // and the work is handed back with its finished sections for the next run.
      if (request.signal?.aborted) {
        request.store.event(fence, { type: 'SECTION_CANCELLED', sectionId: section.id, attempt });
        request.store.park(fence, 'WORKER_CANCELLED', 'RESUME_WHEN_READY');
        return { status: 'WAITING_MODEL', reason: 'WORKER_CANCELLED' };
      }
      if (!produced) {
        request.store.event(fence, { type: 'SECTION_FAILED', sectionId: section.id, attempt, code: lastCode });
        // The provider cannot continue (signed out, limit, changed tool): hand the work back with every
        // finished section checkpointed, so the next enabled provider continues from here.
        if (PROVIDER_UNAVAILABLE.includes(lastCode)) {
          request.store.park(fence, lastCode, 'SWITCH_PROVIDER_OR_WAIT');
          return { status: 'WAITING_MODEL', reason: lastCode };
        }
        if (lastCode === 'WORKER_OUTPUT_INVALID') correction = lastCode;
        continue;
      }
      try {
        const state = commitSection(files, context, {
          sectionId: section.id,
          markdown: produced.markdown,
          references: produced.references,
        });
        request.store.checkpoint(fence, {
          type: 'SECTION_COMMITTED',
          sectionId: section.id,
          completedSectionIds: state.completedSectionIds,
          sectionHash: state.progress.completedSections.find((entry) => entry.id === section.id)?.contentHash,
          routeId: request.route.id,
          packetDigest: request.packet.digest,
          nextAction: state.complete ? 'VERIFY_CANDIDATE' : 'WRITE_NEXT_SECTION',
        });
        accepted = true;
      } catch (error) {
        // Validation failure is a rejected candidate, never partial acceptance.
        lastCode = /^[A-Z_]{3,64}$/.test((error as Error).message) ? (error as Error).message : 'WORKER_OUTPUT_REJECTED';
        correction = lastCode;
        request.store.event(fence, { type: 'SECTION_REJECTED', sectionId: section.id, attempt, code: lastCode });
      }
    }
    if (!accepted)
      return { status: 'WORKER_FAILED', fence, sectionId: section.id, code: lastCode, completedSectionIds: completed() };
  }
  return { status: 'CANDIDATE_COMPLETE', fence, completedSectionIds: completed() };
}
