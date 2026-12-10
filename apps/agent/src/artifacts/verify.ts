import { createHash } from 'node:crypto';
import { parseContentMarkdown } from '../documents/content-markdown.ts';
import type { MarkdownDocument } from '../documents/content-markdown.ts';
import type { Check, CheckStatus, ValidationReport } from './validate.ts';

// Readiness Policy v1 applied to a candidate. This module is pure: it measures what it
// can (sections, word band, tables, citations, render findings) and accepts reviewer
// findings only as claims that must be located in the candidate text. It never lets a
// model confidence, an unavailable vision review or a missing renderer pass a mandatory
// item, and it never downgrades a mandatory status frozen with the requirement revision.

export type CriterionCheck = 'WORD_BAND' | 'STRUCTURE' | 'TABLE' | 'REFERENCES' | 'STUDENT_PARTS' | 'REVIEW';
// Marks the writer must put on text and slots only the student can fill (DECISIONS section 8).
export const SAMPLE_LABEL = 'Sample: replace with your own';
export const SLOT_LABEL = 'Insert here:';

export interface Criterion {
  readonly id: string;
  readonly mandatory: boolean;
  readonly description: string;
  readonly expectedSectionIds?: readonly string[];
  readonly sourceSpan?: unknown;
  readonly check?: CriterionCheck;
}

export interface FrozenCriteria {
  readonly requirementRevisionId: string;
  readonly criteria: readonly Criterion[];
  readonly digest: string;
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`)
      .join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}

const digestOf = (revision: string, criteria: readonly Criterion[]) =>
  createHash('sha256').update(canonical({ revision, criteria })).digest('hex');

// Called when the requirement revision is frozen, before generation. The digest is what
// verifyArtifact later re-derives: a changed mandatory flag or criterion cannot verify.
export function freezeCriteria(requirementRevisionId: string, criteria: readonly Criterion[]): FrozenCriteria {
  const ids = criteria.map((criterion) => criterion.id);
  if (new Set(ids).size !== ids.length || ids.some((id) => !/^[A-Za-z0-9_-]{1,96}$/.test(id)))
    throw new Error('CRITERIA_INVALID');
  const copy = criteria.map((criterion) => Object.freeze(JSON.parse(JSON.stringify(criterion)) as Criterion));
  return Object.freeze({
    requirementRevisionId,
    criteria: Object.freeze(copy),
    digest: digestOf(requirementRevisionId, copy),
  });
}

export interface CriterionReview {
  readonly criterionId: string;
  readonly verdict: 'SUPPORTED' | 'UNSUPPORTED' | 'NOT_ADDRESSED';
  readonly evidence: readonly { sectionId: string; quote: string }[];
  readonly reviewer: { kind: 'SELF_REVIEW' | 'INDEPENDENT_REVIEW'; identity: string };
}

export interface VerifyRequest {
  readonly candidateHash: string;
  readonly requirementRevisionId: string;
  readonly policy: 'READINESS_V1';
  readonly content: string;
  readonly outline: readonly { id: string; title: string }[];
  readonly criteria: FrozenCriteria;
  readonly references: readonly { id: string; title: string; access: 'VERIFIED' | 'INACCESSIBLE' }[];
  readonly wordBand?: { min: number; max: number };
  readonly requiredTables?: readonly { sectionId: string; minBodyRows: number }[];
  // M1-04 validation of the actual render. Absent means the renderer evidence is missing.
  readonly render?: ValidationReport;
  // Why render evidence is missing (RENDERER_UNAVAILABLE, RENDER_TIMEOUT, ...), shown in the report.
  readonly renderFailure?: string;
  readonly reviews: readonly CriterionReview[];
}

export type Evidence =
  | { kind: 'DETERMINISTIC'; detail: string; sectionId?: string }
  | { kind: 'REVIEW'; sectionId: string; quote: string; offset: number; reviewer: string };

export interface CriterionResult {
  readonly id: string;
  readonly mandatory: boolean;
  readonly status: CheckStatus;
  readonly reason: string;
  readonly evidence: readonly Evidence[];
}

export interface VerificationReport {
  readonly schemaVersion: 1;
  readonly policy: 'READINESS_V1';
  readonly requirementRevisionId: string;
  readonly candidateHash: string;
  readonly criteriaDigest: string;
  readonly criteria: readonly CriterionResult[];
  readonly structural: readonly Check[];
  readonly citations: readonly Check[];
  readonly render: readonly Check[];
  readonly visual: { readonly status: 'UNKNOWN'; readonly reason: string };
  readonly limitations: readonly string[];
  readonly mandatory: CheckStatus;
  readonly readiness: 'PREPARED_PRIVATE' | 'DRAFT_INCOMPLETE';
  // FAIL and UNKNOWN mandatory items, in report order.
  readonly unresolved: readonly string[];
}

const check = (id: string, status: CheckStatus, detail: string, location?: string): Check => ({
  id,
  status,
  detail,
  ...(location ? { location } : {}),
});

const worst = (statuses: CheckStatus[]): CheckStatus =>
  statuses.includes('FAIL') ? 'FAIL' : statuses.includes('UNKNOWN') ? 'UNKNOWN' : 'PASS';

// Only reports produced by verifyArtifact in this process can be published; a serialized,
// cloned or hand-built report never confers readiness.
const issued: WeakSet<object> = ((globalThis as Record<symbol, unknown>)[Symbol.for('academic-agent.issued-verification-reports')] ??= new WeakSet<object>()) as WeakSet<object>;
export function isIssuedReport(report: unknown): report is VerificationReport {
  return typeof report === 'object' && report !== null && issued.has(report);
}

export function verifyArtifact(request: VerifyRequest): VerificationReport {
  if (request.policy !== 'READINESS_V1') throw new Error('UNSUPPORTED_POLICY');
  const frozen = request.criteria;
  if (
    !frozen ||
    !Array.isArray(frozen.criteria) ||
    typeof frozen.digest !== 'string' ||
    frozen.digest !== digestOf(frozen.requirementRevisionId, frozen.criteria)
  )
    throw new Error('CRITERIA_NOT_FROZEN');
  if (frozen.requirementRevisionId !== request.requirementRevisionId) throw new Error('REQUIREMENT_REVISION_MISMATCH');

  const structural: Check[] = [];
  const citations: Check[] = [];
  let document: MarkdownDocument | undefined;
  try {
    document = parseContentMarkdown(request.content);
    structural.push(check('content-valid', 'PASS', 'candidate content parses as CandidateContent v1'));
  } catch (error) {
    structural.push(check('content-valid', 'FAIL', (error as Error).message));
  }

  const sectionText = new Map<string, { text: string; charStart: number }>();
  if (document) {
    for (const entry of request.outline) {
      const section = document.sections.find((candidate) => candidate.title === entry.title.normalize('NFC'));
      if (!section) {
        structural.push(check(`section:${entry.id}`, 'FAIL', `required section "${entry.title}" is missing`, entry.id));
        continue;
      }
      const bytes = Buffer.from(request.content);
      sectionText.set(entry.id, {
        text: bytes.subarray(section.startByte, section.endByteExclusive).toString('utf8'),
        charStart: bytes.subarray(0, section.startByte).toString('utf8').length,
      });
      structural.push(check(`section:${entry.id}`, 'PASS', `section "${entry.title}" present`, entry.id));
    }
    if (request.wordBand) {
      const { min, max } = request.wordBand;
      structural.push(
        check(
          'word-band',
          document.wordCount >= min && document.wordCount <= max ? 'PASS' : 'FAIL',
          `${document.wordCount} words (band ${min}-${max})`,
        ),
      );
    }
    for (const required of request.requiredTables ?? []) {
      const entry = request.outline.find((candidate) => candidate.id === required.sectionId);
      const section = entry && document.sections.find((candidate) => candidate.title === entry.title.normalize('NFC'));
      const tables = (section?.nodes ?? []).filter((node) => node.type === 'table');
      const rows = tables.length ? Math.max(...tables.map((table) => (table as { rows: unknown[] }).rows.length)) : 0;
      structural.push(
        check(
          `table:${required.sectionId}`,
          rows >= required.minBodyRows ? 'PASS' : 'FAIL',
          `${rows} body rows (need ${required.minBodyRows})`,
          required.sectionId,
        ),
      );
    }
    const known = new Map(request.references.map((reference) => [reference.id, reference]));
    for (const id of document.citationIds) {
      const reference = known.get(id);
      citations.push(
        !reference
          ? check(`citation:${id}`, 'FAIL', 'cited id is not in the supplied references')
          : reference.access === 'VERIFIED'
            ? check(`citation:${id}`, 'PASS', `bound to "${reference.title}"`)
            : check(`citation:${id}`, 'UNKNOWN', `reference "${reference.title}" was inaccessible, not verified`),
      );
    }
    // Missing citations matter only when the checklist asks for references.
    if (document.citationIds.length === 0 && frozen.criteria.some((criterion) => criterion.check === 'REFERENCES'))
      citations.push(check('citations-present', 'FAIL', 'no citation is bound to a supplied reference'));
  }

  const render: Check[] = [];
  if (!request.render) {
    render.push(
      check(
        'render',
        'UNKNOWN',
        `no render evidence: ${request.renderFailure ?? 'the renderer was unavailable or did not run'}`,
      ),
    );
  } else {
    const problems = request.render.checks.filter((entry) => entry.status !== 'PASS');
    if (problems.length === 0 && request.render.mandatory === 'PASS')
      render.push(check('render', 'PASS', `${request.render.pages} pages rendered, deterministic checks passed`));
    else if (problems.length === 0) render.push(check('render', request.render.mandatory, 'render validation did not pass'));
    for (const problem of problems) render.push({ ...problem, id: `render:${problem.id}` });
  }

  const results: CriterionResult[] = frozen.criteria.map((criterion) => {
    const base = { id: criterion.id, mandatory: criterion.mandatory };
    const bySection = (ids: readonly string[]) => ids.map((id) => structural.find((entry) => entry.id === id)).filter(Boolean) as Check[];
    const measured = (checks: Check[], noun: string): CriterionResult => {
      const status = checks.length ? worst(checks.map((entry) => entry.status)) : 'UNKNOWN';
      const bad = checks.find((entry) => entry.status !== 'PASS');
      return {
        ...base,
        status,
        reason: bad ? `${noun}: ${bad.detail}` : checks.length ? `${noun} verified` : `${noun} could not be measured`,
        evidence: checks.map((entry) => ({ kind: 'DETERMINISTIC' as const, detail: entry.detail, ...(entry.location ? { sectionId: entry.location } : {}) })),
      };
    };
    switch (criterion.check ?? 'REVIEW') {
      case 'WORD_BAND':
        return measured(structural.filter((entry) => entry.id === 'word-band'), 'word band');
      case 'STRUCTURE':
        return measured(
          [...structural.filter((entry) => entry.id === 'content-valid'), ...structural.filter((entry) => entry.id.startsWith('section:'))],
          'required sections',
        );
      case 'TABLE':
        return measured(structural.filter((entry) => entry.id.startsWith('table:')), 'required table');
      case 'REFERENCES':
        return measured(citations, 'citations');
      case 'STUDENT_PARTS': {
        const left = request.content.split(SAMPLE_LABEL).length - 1 + (request.content.split(SLOT_LABEL).length - 1);
        return measured(
          [check('student-parts', left ? 'FAIL' : 'PASS', left ? `${left} part${left === 1 ? '' : 's'} still need${left === 1 ? 's' : ''} your own words, photo or signature` : 'your own parts are filled in')],
          'your parts',
        );
      }
      default: {
        const reviews = request.reviews.filter((review) => review.criterionId === criterion.id);
        if (reviews.length === 0) return { ...base, status: 'UNKNOWN', reason: 'no reviewer finding for this criterion', evidence: [] };
        const evidence: Evidence[] = [];
        const statuses: CheckStatus[] = [];
        const reasons: string[] = [];
        for (const review of reviews) {
          if (review.verdict !== 'SUPPORTED') {
            statuses.push('FAIL');
            reasons.push(`reviewer found the criterion ${review.verdict === 'NOT_ADDRESSED' ? 'not addressed' : 'unsupported'}`);
            continue;
          }
          if (review.evidence.length === 0) {
            statuses.push('FAIL');
            reasons.push('supported verdict carries no located evidence');
            continue;
          }
          for (const item of review.evidence) {
            const section = sectionText.get(item.sectionId);
            const allowed = !criterion.expectedSectionIds || criterion.expectedSectionIds.includes(item.sectionId);
            const at = section && typeof item.quote === 'string' && item.quote.trim().length >= 12 ? section.text.indexOf(item.quote) : -1;
            if (!section || !allowed || at < 0) {
              statuses.push('FAIL');
              reasons.push(`evidence is not located in section ${item.sectionId}`);
            } else {
              statuses.push('PASS');
              evidence.push({
                kind: 'REVIEW',
                sectionId: item.sectionId,
                quote: item.quote,
                offset: section.charStart + at,
                reviewer: `${review.reviewer.kind}:${review.reviewer.identity}`,
              });
            }
          }
        }
        const status = worst(statuses);
        return { ...base, status, reason: reasons[0] ?? 'every finding is located in the candidate text', evidence };
      }
    }
  });

  const unresolved = [
    ...results.filter((result) => result.mandatory && result.status !== 'PASS').map((result) => result.id),
    ...[...structural, ...citations, ...render].filter((entry) => entry.status !== 'PASS').map((entry) => entry.id),
  ].filter((id, index, all) => all.indexOf(id) === index);
  const mandatory = worst([
    ...results.filter((result) => result.mandatory).map((result) => result.status),
    ...[...structural, ...citations, ...render].map((entry) => entry.status),
  ]);
  const limitations = [
    'Visual confidence: UNKNOWN. No eligible vision review ran; layout was checked only by deterministic text-position, page and table checks.',
  ];
  const reviewers = new Set(request.reviews.map((review) => review.reviewer.kind));
  if (reviewers.has('SELF_REVIEW') && !reviewers.has('INDEPENDENT_REVIEW'))
    limitations.push('Rubric coverage was judged by self-review (the producing agent); it is located in the text but not independently reviewed.');
  const report: VerificationReport = Object.freeze({
    schemaVersion: 1 as const,
    policy: request.policy,
    requirementRevisionId: request.requirementRevisionId,
    candidateHash: request.candidateHash,
    criteriaDigest: frozen.digest,
    criteria: results,
    structural,
    citations,
    render,
    visual: {
      status: 'UNKNOWN' as const,
      reason: 'No eligible free vision review ran; subjective visual confidence is disclosed UNKNOWN, not a pass',
    },
    limitations,
    mandatory,
    readiness: mandatory === 'PASS' ? ('PREPARED_PRIVATE' as const) : ('DRAFT_INCOMPLETE' as const),
    unresolved,
  });
  issued.add(report);
  return report;
}

export interface ProgressHistory {
  readonly scope: string;
  readonly unresolved: readonly string[];
  readonly consecutive: number;
  readonly nonprogress: boolean;
}

// Two consecutive content revisions that remove no unresolved mandatory item and add no
// verified evidence trigger a resumable nonprogress checkpoint. A new requirement
// revision starts a new scope. This limits repetition, not total revisions.
export function trackProgress(
  history: ProgressHistory | undefined,
  unresolved: readonly string[],
  addedVerifiedEvidence: number,
  scope = 'default',
): ProgressHistory {
  const current = [...unresolved].sort();
  if (!history || history.scope !== scope) return { scope, unresolved: current, consecutive: 0, nonprogress: false };
  const removed = history.unresolved.some((id) => !current.includes(id));
  const consecutive = removed || addedVerifiedEvidence > 0 ? 0 : history.consecutive + 1;
  return { scope, unresolved: current, consecutive, nonprogress: consecutive >= 2 };
}
