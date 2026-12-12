import { withDeadline } from '../workers/shared/deadline.ts';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import type { AttemptFence } from '../../../../packages/contracts/src/index.ts';
import { candidateContextFromPacket } from '../documents/candidate-context.ts';
import { candidateStore, loadCandidate } from '../documents/candidate-io.ts';
import { runCandidate } from '../workers/shared/runner.ts';
import type { RunOutcome, RunRequest } from '../workers/shared/runner.ts';
import { generateDocx } from './docx.ts';
import { discoverRenderer, renderDocxToPdf } from './render.ts';
import type { Renderer } from './render.ts';
import { validateRender } from './validate.ts';
import type { ValidationReport } from './validate.ts';
import { verifyArtifact } from './verify.ts';
import type { CriterionReview, FrozenCriteria, VerificationReport } from './verify.ts';
import { publishCandidate } from './publish.ts';
import { writePreviews } from './previews.ts';
import type { PreviewManifest } from './previews.ts';
import type { ArtifactRef, PublishConflict } from './publish.ts';

// The one production path from an authorized packet to a published, checked DOCX:
//   route/packet gates -> runner (attempt CAS) -> VERIFYING -> DOCX -> real render ->
//   deterministic checks -> rubric verification -> journaled publication.
// Every step after the runner is deterministic engine code; a reviewer is a port and its
// findings are accepted only when located in the candidate text.

export type CriterionReviewer = (input: {
  content: string;
  criteria: FrozenCriteria;
  outline: readonly { id: string; title: string }[];
  signal: AbortSignal;
}) => Promise<readonly CriterionReview[]>;

export interface PrepareRequest extends RunRequest {
  title: string;
  criteria: FrozenCriteria;
  wordBand?: { min: number; max: number };
  requiredTables?: readonly { sectionId: string; minBodyRows: number }[];
  reviewer: CriterionReviewer;
  // Scratch directory for render runs (never the candidate workspace).
  renderDirectory: string;
  renderer?: Renderer;
  renderTimeoutMs?: number;
  reviewTimeoutMs?: number;
  priorArtifactId?: string;
}

export type PrepareOutcome =
  | Exclude<RunOutcome, { status: 'CANDIDATE_COMPLETE' }>
  | {
      status: 'PUBLISHED';
      artifact: ArtifactRef;
      report: VerificationReport;
      render: ValidationReport | undefined;
      previews: PreviewManifest | undefined;
    }
  | { status: 'PUBLISH_CONFLICT'; conflict: PublishConflict }
  | { status: 'VERIFICATION_ERROR'; code: string };

export async function prepareArtifact(request: PrepareRequest): Promise<PrepareOutcome> {
  const run = await runCandidate(request);
  if (run.status !== 'CANDIDATE_COMPLETE') return run;
  const { store, workId } = request;
  const fence = run.fence;
  try {
    store.beginVerification(fence);
  } catch (error) {
    if ((error as Error).message === 'STALE_ATTEMPT' || (error as Error).message === 'INVALID_TRANSITION')
      return { status: 'STALE_ATTEMPT', fence, completedSectionIds: run.completedSectionIds };
    throw error;
  }
  try {
    return await verifyAndPublish(request, fence);
  } catch (error) {
    // An unexpected error must not leave the work claimed in VERIFYING: release it under its fence.
    const code = /^[A-Z_]{3,64}$/.test((error as Error).message) ? (error as Error).message : 'VERIFICATION_FAILED';
    try {
      store.release(fence, 'RETRYING', code, 'RETRY_VERIFICATION');
    } catch {
      // already fenced (takeover/restart): nothing left to release
    }
    return { status: 'VERIFICATION_ERROR', code };
  }
}

async function verifyAndPublish(request: PrepareRequest, fence: AttemptFence): Promise<PrepareOutcome> {
  const { store, workId } = request;
  const context = candidateContextFromPacket(request.packet, request.plan, request.packetSource ?? 'LIVE_METADATA');
  const state = loadCandidate(candidateStore(request.profileRoot, workId), context);
  if (!state || !state.complete) throw new Error('CANDIDATE_INCOMPLETE_CHECKPOINT');
  const packetReferences = new Set(
    request.packet.documents.filter((document) => document.role === 'REFERENCE').map((document) => document.id),
  );
  const generated = await generateDocx({
    markdown: state.content,
    title: request.title,
    references: state.references.references.map(({ id, title }) => ({ id, title })),
  });
  mkdirSync(request.renderDirectory, { recursive: true });
  const stagingPath = join(request.renderDirectory, `candidate-${generated.docxHash}.docx`);
  writeFileSync(stagingPath, generated.docx);

  // Review the committed text while the short-lived authorization is fresh.
  // Rendering consumes no model access and can outlast the route.
  let reviews: readonly CriterionReview[] = [];
  try {
    reviews = await withDeadline(request.reviewTimeoutMs ?? 10 * 60 * 1000, signal => request.reviewer({
      content: state.content,
      criteria: request.criteria,
      outline: context.outline,
      signal,
    }));
  } catch {
    reviews = []; // no reviewer finding leaves each reviewed criterion UNKNOWN
  }

  // Render failure is a visible UNKNOWN, never a silent pass and never a crash of the run.
  let validation: ValidationReport | undefined;
  let renderFailure: string | undefined;
  let renderedPdf: Buffer | undefined;
  try {
    const rendered = await renderDocxToPdf({
      docx: generated.docx,
      workDirectory: request.renderDirectory,
      ...(request.renderer ? { renderer: request.renderer } : { renderer: discoverRenderer() }),
      ...(request.renderTimeoutMs ? { timeoutMs: request.renderTimeoutMs } : {}),
    });
    renderedPdf = rendered.pdf;
    validation = await validateRender({
      manifest: generated.manifest,
      docx: generated.docx,
      pdf: rendered.pdf,
      ...(request.wordBand ? { wordBand: request.wordBand } : {}),
    });
  } catch (error) {
    renderFailure = /^[A-Z_]{3,64}$/.test((error as Error).message) ? (error as Error).message : 'RENDER_FAILED';
  }

  const report = verifyArtifact({
    candidateHash: createHash('sha256').update(generated.docx).digest('hex'),
    requirementRevisionId: request.plan.requirementRevisionId,
    policy: 'READINESS_V1',
    content: state.content,
    outline: context.outline,
    criteria: request.criteria,
    references: state.references.references.map(({ id, title, packetReferenceId }) => ({
      id,
      title,
      access: packetReferences.has(packetReferenceId) ? ('VERIFIED' as const) : ('INACCESSIBLE' as const),
    })),
    ...(request.wordBand ? { wordBand: request.wordBand } : {}),
    ...(request.requiredTables ? { requiredTables: request.requiredTables } : {}),
    ...(validation ? { render: validation } : {}),
    ...(renderFailure ? { renderFailure } : {}),
    reviews,
  });
  const result = publishCandidate(store, {
    fence,
    stagingPath,
    sha256: generated.docxHash,
    expectedRequirementRevisionId: request.plan.requirementRevisionId,
    report,
    ...(request.priorArtifactId ? { priorArtifactId: request.priorArtifactId } : {}),
  });
  if (result.status === 'CONFLICT') return { status: 'PUBLISH_CONFLICT', conflict: result };
  // Page images of the real render, bound to this version by hash. A failure only means the
  // desktop shows "preview unavailable"; it never changes readiness or hides the artifact.
  let previews: PreviewManifest | undefined;
  if (renderedPdf) {
    try {
      previews = await writePreviews({
        profileRoot: store.root,
        artifactId: result.artifactId,
        artifactSha256: result.sha256,
        pdf: renderedPdf,
      });
    } catch {
      previews = undefined;
    }
  }
  return { status: 'PUBLISHED', artifact: result, report, render: validation, previews };
}
