import { withDeadline } from './deadline.ts';
import { readPacket } from '../../documents/broker.ts';
import type { PacketDocument, PacketManifest } from '../../documents/packet.ts';
import { candidateContextFromPacket } from '../../documents/candidate-context.ts';
import { candidateStore, commitSection, loadCandidate } from '../../documents/candidate-io.ts';
import type { EligibleRoute, RouteBlocked } from './routes.ts';
import type { Store } from '../../store/database.ts';
import type { AttemptFence } from '../../../../../packages/contracts/src/index.ts';
import type { ReferencesDocument } from '../../../../../packages/contracts/src/candidate.ts';

// Durable, engine-driven section runner. The worker is a port that returns text for
// ONE outline section; it holds no file handle, tool or credential. Every durable
// effect passes the M1-01 attempt CAS first (store.guard), so a stale or taken-over
// attempt can never commit candidate bytes or write a checkpoint. Worker output is an
// untrusted candidate: only candidate-io's trusted parser/validator can accept it.

export interface SectionRequest {
  readonly correction?: string;
  readonly sectionId: string;
  readonly title: string;
  readonly documents: readonly PacketDocument[];
  // Already-accepted content, so a fresh session resumes without rewriting it.
  readonly completedContent: string;
  // References already accepted for this candidate (the next commit replaces the whole document).
  readonly completedReferences: ReferencesDocument;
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
  route: EligibleRoute;
  // Re-evaluated before claim and before every dispatch (expiry, drift, account).
  recheckRoute: () => EligibleRoute | RouteBlocked;
  packet: PacketManifest;
  packetSource?: PacketManifest['source'];
  plan: {
    requirementRevisionId: string;
    outline: readonly { id: string; title: string }[];
  };
  worker: SectionWorker;
  sectionAttempts?: number;
  sectionTimeoutMs?: number;
}

function currentRoute(request: RunRequest): EligibleRoute | undefined {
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
      let produced: { markdown: string; references: ReferencesDocument } | undefined;
      try {
        produced = await withDeadline(timeoutMs, signal => request.worker.generateSection({
          ...(attempt > 1 && lastCode !== 'WORKER_TIMEOUT' && lastCode !== 'WORKER_ERROR'
            ? { correction: 'Your previous section failed validation. Use the exact requested heading, nonempty Markdown and the references marker followed by a valid JSON array. Cite only supplied sources.' }
            : {}),
          sectionId: section.id,
          title: section.title,
          documents,
          completedContent: loadCandidate(files, context)?.content ?? '',
          completedReferences: loadCandidate(files, context)?.references ?? { schemaVersion: 1, references: [] },
          signal,
        }));
      } catch (error) {
        lastCode = error instanceof Error && error.message === 'WORKER_TIMEOUT' ? 'WORKER_TIMEOUT'
          : error instanceof Error && error.message === 'WORKER_OUTPUT_INVALID' ? 'WORKER_OUTPUT_INVALID' : 'WORKER_ERROR';
      }
      // The attempt may have been fenced (takeover, restart) while the worker ran.
      try {
        request.store.guard(fence);
      } catch {
        return { status: 'STALE_ATTEMPT', fence, completedSectionIds: completed() };
      }
      if (!produced) {
        request.store.event(fence, { type: 'SECTION_FAILED', sectionId: section.id, attempt, code: lastCode });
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
        request.store.event(fence, { type: 'SECTION_REJECTED', sectionId: section.id, attempt, code: lastCode });
      }
    }
    if (!accepted)
      return { status: 'WORKER_FAILED', fence, sectionId: section.id, code: lastCode, completedSectionIds: completed() };
  }
  return { status: 'CANDIDATE_COMPLETE', fence, completedSectionIds: completed() };
}
