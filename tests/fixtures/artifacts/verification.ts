import { readFileSync } from 'node:fs';
import { parseContentMarkdown } from '../../../apps/agent/src/documents/content-markdown.ts';
import { freezeCriteria } from '../../../apps/agent/src/artifacts/verify.ts';
import type { CriterionReview, VerifyRequest } from '../../../apps/agent/src/artifacts/verify.ts';

// Shared synthetic verification inputs built from the committed report fixture.
const root = new URL('../assignments/report/', import.meta.url);
export const content = readFileSync(new URL('expected-content.md', root), 'utf8');
export const rubric = JSON.parse(readFileSync(new URL('rubric.json', root), 'utf8')) as {
  criteria: { id: string; mandatory: boolean; description: string; expectedSectionIds: string[] }[];
};
export const referenceFile = JSON.parse(readFileSync(new URL('references.json', root), 'utf8')) as {
  references: { id: string; title: string }[];
};

const sectionIds = rubric.criteria[0].expectedSectionIds;
const parsed = parseContentMarkdown(content);
export const outline = parsed.sections.map((section, index) => ({ id: sectionIds[index], title: section.title }));
export const deterministic: Record<string, 'WORD_BAND' | 'STRUCTURE' | 'TABLE' | 'REFERENCES'> = {
  R_WORD_BAND: 'WORD_BAND',
  R_STRUCTURE: 'STRUCTURE',
  R_TABLE: 'TABLE',
  R_REFERENCES: 'REFERENCES',
};
export const frozen = freezeCriteria(
  'synthetic-report-v1',
  rubric.criteria.map((criterion) => ({ ...criterion, check: deterministic[criterion.id] ?? 'REVIEW' })),
);
export const render = {
  pages: 2,
  checks: [],
  mandatory: 'PASS' as const,
  textBounds: [],
  visual: { status: 'UNKNOWN' as const, reason: 'no vision' },
};

// A reviewer finding whose quote is the opening words of the first expected section.
export function supportedReviews(text = content): CriterionReview[] {
  const document = parseContentMarkdown(text);
  return rubric.criteria
    .filter((criterion) => !deterministic[criterion.id])
    .map((criterion) => {
      const sectionId = criterion.expectedSectionIds[0];
      const title = outline.find((entry) => entry.id === sectionId)!.title;
      const section = document.sections.find((entry) => entry.title === title)!;
      const paragraph = section.nodes.find((node) => node.type === 'paragraph') as { children: { type: string; value?: string }[] };
      const quote = (paragraph.children[0].value as string).slice(0, 60);
      return {
        criterionId: criterion.id,
        verdict: 'SUPPORTED' as const,
        evidence: [{ sectionId, quote }],
        reviewer: { kind: 'SELF_REVIEW' as const, identity: 'fixture-reviewer' },
      };
    });
}

export function request(overrides: Partial<VerifyRequest> = {}): VerifyRequest {
  return {
    candidateHash: 'a'.repeat(64),
    requirementRevisionId: 'synthetic-report-v1',
    policy: 'READINESS_V1',
    content,
    outline,
    criteria: frozen,
    references: referenceFile.references.map(({ id, title }) => ({ id, title, access: 'VERIFIED' as const })),
    wordBand: { min: 900, max: 1100 },
    requiredTables: [{ sectionId: 'comparison', minBodyRows: 3 }],
    render,
    reviews: supportedReviews(),
    ...overrides,
  };
}
