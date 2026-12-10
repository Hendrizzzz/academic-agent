import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import type { AttemptFence } from '../../../../packages/contracts/src/index.ts';
import type { Store } from '../store/database.ts';
import type { ArtifactRef, PublishConflict } from '../store/publication.ts';
import type { VerificationReport } from './verify.ts';

export type { ArtifactRef, PublishConflict } from '../store/publication.ts';

export const DOCX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MAX_CANDIDATE_BYTES = 50_000_000;

export interface PublishRequest {
  readonly fence: AttemptFence;
  // The staged candidate file and the hash the verifier reported on.
  readonly stagingPath: string;
  readonly sha256: string;
  readonly expectedRequirementRevisionId: string;
  readonly priorArtifactId?: string;
  readonly report: VerificationReport;
  readonly contentType?: string;
  readonly humanBaseline?: { readonly path: string; readonly sha256: string };
}

// Concise, optional-review preparation brief: actual checks, rubric findings, limitations and
// the next action. It never claims submission and never asks for approval of ordinary local work.
export function preparationBrief(report: VerificationReport): string {
  const all = [...report.structural, ...report.citations, ...report.render];
  const count = (status: string) => all.filter((check) => check.status === status).length;
  const lines = [
    `# Preparation brief`,
    '',
    `Readiness: ${report.readiness} (requirement revision ${report.requirementRevisionId}, candidate ${report.candidateHash.slice(0, 12)})`,
    `Deterministic checks: ${count('PASS')} pass, ${count('FAIL')} fail, ${count('UNKNOWN')} unknown.`,
    '',
    '## Rubric findings',
    ...report.criteria.map(
      (criterion) =>
        `- ${criterion.id}${criterion.mandatory ? '' : ' (advisory)'}: ${criterion.status} - ${criterion.reason}` +
        (criterion.evidence.length ? ` [${criterion.evidence.length} located]` : ''),
    ),
    '',
    '## Limitations',
    ...report.limitations.map((line) => `- ${line}`),
    '',
    '## Next action',
    report.readiness === 'PREPARED_PRIVATE'
      ? 'Ready for optional review or your configured submission policy. Nothing has been submitted.'
      : `Resolve: ${report.unresolved.join(', ') || 'mandatory evidence'}. The draft is saved and editable; it is not ready.`,
  ];
  return lines.join('\n');
}

// Reads the staged candidate, checks it against the reported hash, and publishes through the
// store's journal and attempt/revision/ownership CAS. Returns ArtifactRef (PREPARED_PRIVATE or
// DRAFT_INCOMPLETE) or a typed PublishConflict; the staged file is never deleted here.
export function publishCandidate(store: Store, request: PublishRequest): ArtifactRef | PublishConflict {
  const stat = lstatSync(request.stagingPath);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size > MAX_CANDIDATE_BYTES)
    throw new Error('STAGING_PATH_REFUSED');
  const bytes = readFileSync(request.stagingPath);
  if (createHash('sha256').update(bytes).digest('hex') !== request.sha256)
    return { status: 'CONFLICT', code: 'HASH_MISMATCH' };
  return store.publishVerified({
    fence: request.fence,
    bytes,
    report: request.report,
    brief: preparationBrief(request.report),
    contentType: request.contentType ?? DOCX_CONTENT_TYPE,
    expectedRequirementRevisionId: request.expectedRequirementRevisionId,
    ...(request.priorArtifactId ? { priorArtifactId: request.priorArtifactId } : {}),
    ...(request.humanBaseline ? { humanBaseline: request.humanBaseline } : {}),
  });
}
