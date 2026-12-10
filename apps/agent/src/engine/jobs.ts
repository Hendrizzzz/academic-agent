import type { Store } from '../store/database.ts';
import { readPacket } from '../documents/broker.ts';
import type { DocumentScope, SyntheticPublicGrant } from '../documents/grants.ts';
import { prepareArtifact } from '../artifacts/pipeline.ts';
import type { PrepareOutcome } from '../artifacts/pipeline.ts';
import type { Renderer } from '../artifacts/render.ts';
import { createModelReviewer } from '../artifacts/model-reviewer.ts';
import { createSectionWorker } from '../workers/section-worker.ts';
import type { ProviderAdapter } from '../providers/adapters.ts';
import { openSession } from '../providers/session.ts';
import type { ProviderSession } from '../providers/session.ts';
import type { ProviderSettings } from '../providers/types.ts';
import type { OpenCodeAdapter } from '../providers/opencode.ts';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Revision } from '../workers/section-worker.ts';
import { buildPlanPrompt, extractText, frozenCriteria, getAssignment, parsePlan, savePlan } from './assignments.ts';
import type { AssignmentRow } from './assignments.ts';
import { aiConfirmed, loadStudent, studentPromptBlock } from '../context/student.ts';

// Runs queued work from the engine: no prompt from the student is needed. For each work order it walks
// the student's enabled providers in their order (the writing role first, if set). A provider that is
// off, signed out, at its limit, too small or too weak hands over to the next one; finished sections
// are checkpointed and kept. When none is left the work waits with the reasons, and nothing is faked.

export interface JobDeps {
  store: Store;
  profileRoot: string;
  profileId: string;
  adapters: () => readonly ProviderAdapter[];
  settings: () => ProviderSettings;
  renderDirectory: string;
  renderer?: Renderer;
  // Tests only: the sanitized fixture path for SYNTHETIC_PUBLIC assignments.
  source?: 'LIVE_METADATA' | 'SANITIZED_FIXTURE';
  publicSyntheticGrant?: (scope: DocumentScope) => SyntheticPublicGrant;
  sectionAttempts?: number;
  sectionTimeoutMs?: number;
  reviewTimeoutMs?: number;
}

export type JobOutcome =
  | PrepareOutcome
  | { status: 'WAITING_MODEL'; reason: string; tried: string[] }
  | { status: 'NEEDS_YOU'; reason: string }
  | { status: 'NOT_RUNNABLE' };

const RESERVED_CONTEXT = 60_000;

export function providerOrder(settings: ProviderSettings, role: 'writing' | 'checking'): string[] {
  const preferred = settings.roles[role];
  return preferred && settings.order.includes(preferred) ? [preferred, ...settings.order.filter((id) => id !== preferred)] : [...settings.order];
}

// The next work order the engine can pick up by itself: an added assignment that is queued, waiting for
// a model, or due a retry, with no attempt running. Earliest due date first, then oldest.
export function nextRunnable(store: Store, skip: ReadonlySet<string> = new Set()): string | undefined {
  const rows = store.db
    .prepare(
      `SELECT w.id FROM work_orders w JOIN assignments a ON a.revision_id = w.requirement_revision_id AND a.profile_id = w.profile_id
       WHERE w.profile_id = ? AND w.current_attempt_id IS NULL AND w.state IN ('READY_TO_PREPARE','WAITING_MODEL','RETRYING')
         AND (w.retry_at IS NULL OR w.retry_at <= ?)
       ORDER BY a.due IS NULL, a.due, w.created_at, w.rowid LIMIT 200`,
    )
    .all(store.profileId, new Date().toISOString()) as { id: string }[];
  return rows.find((row) => !skip.has(row.id))?.id;
}

// In bytes, an upper bound on what one prompt carries: every document (JSON-escaped), the packet
// manifest, the instructions and the sections already written.
function requiredContext(assignment: AssignmentRow): number {
  const documents = assignment.documents.reduce((total, document) => total + document.extracted.bytes, 0);
  return Math.ceil(documents * 1.25) + RESERVED_CONTEXT + 16_384;
}

async function open(deps: JobDeps, adapter: ProviderAdapter, workId: string, assignment: AssignmentRow) {
  const authorization = {
    authority: 'STANDING_RELEVANT_DOCUMENTS' as const,
    authorizationId: `standing-${assignment.revisionId}`,
    profileId: deps.profileId,
    projectId: assignment.projectId,
    requirementRevisionId: assignment.revisionId,
    workOrderId: workId,
    material: assignment.material,
    expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
    destination: { mode: 'LOCAL_ONLY' as const, projectId: assignment.projectId },
    exclusions: [],
    limits: { maxFileBytes: 20 * 1024 * 1024, maxPacketBytes: 60 * 1024 * 1024, reservedContextTokens: RESERVED_CONTEXT },
    documents: assignment.documents,
  };
  // OpenCode keeps its own live gate and private server; everything else uses the neutral gate.
  if (adapter.kind === 'opencode' && 'open' in adapter)
    return (adapter as OpenCodeAdapter).open({ profileId: deps.profileId, workId, authorization, requiredContext: requiredContext(assignment) });
  return openSession({
    adapter,
    settings: deps.settings,
    store: deps.store,
    profileRoot: deps.profileRoot,
    profileId: deps.profileId,
    workId,
    requiredContext: requiredContext(assignment),
    ...(deps.source ? { source: deps.source } : {}),
    ...(assignment.material === 'SYNTHETIC_PUBLIC' && deps.publicSyntheticGrant ? { publicSyntheticGrant: deps.publicSyntheticGrant } : {}),
    authorization,
  });
}

async function plan(deps: JobDeps, session: ProviderSession, assignment: AssignmentRow): Promise<AssignmentRow> {
  // The engine's own starter checklist is not assignment material: shown to the planner, it gets
  // copied into the plan as a vague item no reviewer can ever confirm.
  const documents = readPacket(session.packet, session.source)
    .map((document) => ({ document, meta: session.packet.documents.find((entry) => entry.id === document.id)! }))
    .filter(({ meta }) => meta.locator !== 'engine:plan')
    .map(({ document, meta }) => ({ id: document.id, role: meta.role, title: meta.title, text: document.extracted.toString('utf8') }));
  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const prompt =
      buildPlanPrompt(documents) + (attempt > 1 ? '\n\nCORRECTION: your previous answer was not valid JSON in the required shape. Answer again with only the JSON object.' : '');
    try {
      return savePlan(deps.store, deps.profileRoot, assignment, parsePlan(await session.prompt(prompt, AbortSignal.timeout(deps.sectionTimeoutMs ?? 10 * 60 * 1000))));
    } catch (error) {
      lastError = error;
      if ((error as Error).message !== 'PLAN_INVALID') break;
    }
  }
  throw lastError;
}

// For a revision order: the student's request and the version it revises, read from the file as it is
// now, so edits the student made in Word are what gets revised. The hash is the publish-time baseline.
async function revisionInput(store: Store, workId: string): Promise<{ worker: Revision; baseline: { path: string; sha256: string } } | undefined> {
  const request = store.revisionNotes(workId);
  if (!request?.parent_artifact_id) return undefined;
  const parent = store.db.prepare('SELECT path, sha256 FROM artifacts WHERE id=? AND profile_id=?').get(request.parent_artifact_id, store.profileId) as
    | { path: string; sha256: string }
    | undefined;
  if (!parent) return undefined;
  let bytes: Buffer;
  try {
    bytes = readFileSync(parent.path);
  } catch {
    return undefined;
  }
  const now = createHash('sha256').update(bytes).digest('hex');
  let previous: string;
  try {
    previous = await extractText('previous.docx', bytes);
  } catch {
    return undefined;
  }
  return { worker: { notes: request.notes, previous, editedByStudent: now !== parent.sha256 }, baseline: { path: parent.path, sha256: now } };
}

const MAX_LAPS = 40;
const RENEW = ['ROUTE_NOT_CURRENT', 'STALE_ROUTE', 'ROUTE_DRIFT', 'STALE_EVIDENCE'];

// One provider, one route: plan if needed, then write, check and publish what this route allows.
async function attempt(
  deps: JobDeps,
  adapter: ProviderAdapter,
  workId: string,
  assignment: AssignmentRow,
  settings: ProviderSettings,
  adapters: Map<string, ProviderAdapter>,
  signal: AbortSignal | undefined,
): Promise<{ assignment: AssignmentRow; outcome?: JobOutcome; reason?: string }> {
  const { store } = deps;
  const sessions: ProviderSession[] = [];
  const opened = async (target: ProviderAdapter) => {
    const session = await open(deps, target, workId, assignment);
    if (!('reason' in session)) sessions.push(session);
    return session;
  };
  try {
    let session = await opened(adapter);
    if ('reason' in session) return { assignment, reason: session.reason };
    if (!assignment.plan) {
      try {
        assignment = await plan(deps, session, assignment);
      } catch (error) {
        return { assignment, reason: (error as Error).message };
      }
      // The packet must now carry the checklist; capture it afresh.
      session = await opened(adapter);
      if ('reason' in session) return { assignment, reason: session.reason };
    }
    // A written ban on AI the student has not overridden in their own settings: hand back, do not write.
    const student = loadStudent(store);
    if (assignment.plan!.aiPolicy?.rule === 'FORBIDDEN' && !aiConfirmed(student, assignment.course)) {
      store.wait(workId, 'AI_NOT_ALLOWED', 'CONFIRM_AI_RULE_OR_DO_IT_YOURSELF', 'NEEDS_YOU');
      return { assignment, outcome: { status: 'NEEDS_YOU', reason: 'AI_NOT_ALLOWED' } };
    }
    const revision = await revisionInput(store, workId);
    const writer: ProviderSession = session;
    // An optional separate checker; otherwise the writer reviews its own work (labelled as such).
    let reviewer = writer;
    const checkerId = settings.roles.checking;
    if (checkerId && checkerId !== adapter.id && adapters.has(checkerId)) {
      const checker = await opened(adapters.get(checkerId)!);
      if (!('reason' in checker)) reviewer = checker;
    }
    const outcome = await prepareArtifact({
      store,
      profileRoot: deps.profileRoot,
      workId,
      route: writer.route,
      recheckRoute: writer.recheckRoute,
      packet: writer.packet,
      packetSource: writer.source,
      plan: { requirementRevisionId: assignment.revisionId, outline: assignment.plan!.outline },
      worker: createSectionWorker({
        packet: writer.packet,
        prompt: writer.prompt,
        student: studentPromptBlock(student),
        personal: new Set(assignment.plan!.outline.filter((section) => section.personal).map((section) => section.id)),
        ...(revision ? { revision: revision.worker } : {}),
      }),
      ...(revision ? { humanBaseline: revision.baseline } : {}),
      title: assignment.plan!.title,
      criteria: frozenCriteria(assignment),
      ...(assignment.plan!.wordBand ? { wordBand: assignment.plan!.wordBand } : {}),
      reviewer: createModelReviewer({ identity: reviewer.providerId, prompt: reviewer.prompt }),
      renderDirectory: deps.renderDirectory,
      ...(deps.renderer ? { renderer: deps.renderer } : {}),
      ...(deps.sectionAttempts ? { sectionAttempts: deps.sectionAttempts } : {}),
      ...(deps.sectionTimeoutMs ? { sectionTimeoutMs: deps.sectionTimeoutMs } : {}),
      ...(deps.reviewTimeoutMs ? { reviewTimeoutMs: deps.reviewTimeoutMs } : {}),
      ...(signal ? { signal } : {}),
    });
    if (outcome.status === 'WAITING_MODEL') return { assignment, reason: outcome.reason };
    if (outcome.status === 'WORKER_FAILED') {
      // Too weak for this task: give the attempt back (sections it did finish stay) and try the next one.
      try {
        store.release(outcome.fence, 'RETRYING', outcome.code, 'RETRY_WITH_NEXT_PROVIDER');
      } catch {
        return { assignment, outcome };
      }
      return { assignment, reason: outcome.code };
    }
    return { assignment, outcome };
  } finally {
    for (const session of sessions) await session.close?.().catch(() => undefined);
  }
}

export async function runWork(deps: JobDeps, workId: string, signal?: AbortSignal): Promise<JobOutcome> {
  const { store } = deps;
  const work = store.getWork(workId);
  let assignment = work ? getAssignment(store, work.requirement_revision_id) : undefined;
  if (!work || !assignment || work.current_attempt_id || !['READY_TO_PREPARE', 'WAITING_MODEL', 'RETRYING'].includes(work.state))
    return { status: 'NOT_RUNNABLE' };
  const settings = deps.settings();
  const adapters = new Map(deps.adapters().map((adapter) => [adapter.id, adapter]));
  const writers = providerOrder(settings, 'writing');
  const tried: string[] = [];
  if (writers.length === 0) {
    store.wait(workId, 'NO_PROVIDER_ENABLED', 'CONNECT_AN_AI');
    return { status: 'WAITING_MODEL', reason: 'NO_PROVIDER_ENABLED', tried };
  }
  for (const id of writers) {
    const adapter = adapters.get(id);
    if (!adapter) continue;
    // A route is short-lived by design (under a minute for OpenCode): when it lapses while the
    // provider is still fine, open a fresh one and continue from the checkpoint.
    for (let lap = 1; lap <= MAX_LAPS; lap++) {
      if (signal?.aborted) return { status: 'WAITING_MODEL', reason: 'CANCELLED', tried };
      const result = await attempt(deps, adapter, workId, assignment, settings, adapters, signal);
      assignment = result.assignment;
      if (result.outcome) return result.outcome;
      if (!RENEW.includes(result.reason!)) {
        tried.push(`${id}:${result.reason}`);
        break;
      }
    }
  }
  const reason = tried.length ? 'NO_PROVIDER_AVAILABLE' : 'NO_PROVIDER_ENABLED';
  try {
    store.wait(workId, reason, 'CONNECT_AN_AI');
  } catch {
    // paused, cancelled or taken over meanwhile: leave it as the student set it
  }
  return { status: 'WAITING_MODEL', reason, tried };
}
