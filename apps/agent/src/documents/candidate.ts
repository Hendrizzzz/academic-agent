import { readFileSync } from 'node:fs';
import { parseContentMarkdown } from './content-markdown.ts';
import type {
  CandidateContent,
  ProgressDocument,
  ReferencesDocument,
} from '../../../../packages/contracts/src/candidate.ts';

type Schema = Record<string, unknown>;
const referencesSchema = JSON.parse(
  readFileSync(
    new URL('../../../../packages/contracts/schemas/references.schema.json', import.meta.url),
    'utf8',
  ),
) as Schema;
const progressSchema = JSON.parse(
  readFileSync(
    new URL('../../../../packages/contracts/schemas/progress.schema.json', import.meta.url),
    'utf8',
  ),
) as Schema;

export interface CandidateContext {
  requirementRevisionId: string;
  outline: readonly { id: string; title: string }[];
  references: readonly { id: string; title: string; locator: string }[];
  criterionIds: readonly string[];
  maxContentBytes: number;
  maxJsonBytes: number;
}

function record(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null
    ? (value as Record<string, unknown>)
    : undefined;
}

// Interpreter for the exact trusted draft-2020-12 subset used by these two
// normative schemas. No remote refs, dynamic code or permissive keyword fallback.
// Schema drift to an unsupported keyword fails closed, rather than accepting data.
function matches(value: unknown, schema: Schema, root: Schema, depth = 0): boolean {
  const supported = [
    '$schema',
    '$id',
    '$ref',
    '$defs',
    'type',
    'additionalProperties',
    'required',
    'properties',
    'const',
    'enum',
    'pattern',
    'minLength',
    'maxLength',
    'minItems',
    'maxItems',
    'items',
  ];
  if (depth > 32 || Object.keys(schema).some((key) => !supported.includes(key)))
    throw new Error('UNSUPPORTED_CANDIDATE_SCHEMA');
  if (typeof schema.$ref === 'string') {
    const reference = /^#\/\$defs\/([A-Za-z]+)$/.exec(schema.$ref);
    const definition = reference && record(record(root.$defs)?.[reference[1]]);
    if (!definition) throw new Error('UNSUPPORTED_CANDIDATE_SCHEMA');
    if (!matches(value, definition, root, depth + 1)) return false;
  }
  if (Object.hasOwn(schema, 'const') && !Object.is(value, schema.const)) return false;
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) return false;
  if (schema.type === 'object') {
    const data = record(value),
      properties = record(schema.properties);
    if (!data || !properties || !Array.isArray(schema.required)) return false;
    if (!schema.required.every((key) => typeof key === 'string' && Object.hasOwn(data, key)))
      return false;
    if (schema.additionalProperties !== false) throw new Error('UNSUPPORTED_CANDIDATE_SCHEMA');
    for (const [key, entry] of Object.entries(data)) {
      if (!Object.hasOwn(properties, key)) return false;
      const property = record(properties[key]);
      if (!property || !matches(entry, property, root, depth + 1)) return false;
    }
  } else if (schema.type === 'array') {
    if (
      !Array.isArray(value) ||
      (typeof schema.minItems === 'number' && value.length < schema.minItems) ||
      (typeof schema.maxItems === 'number' && value.length > schema.maxItems)
    )
      return false;
    const itemSchema = record(schema.items);
    if (!itemSchema) throw new Error('UNSUPPORTED_CANDIDATE_SCHEMA');
    if (!value.every((item) => matches(item, itemSchema, root, depth + 1))) return false;
  } else if (schema.type === 'string') {
    if (typeof value !== 'string') return false;
    const length = [...value].length;
    if (
      (typeof schema.minLength === 'number' && length < schema.minLength) ||
      (typeof schema.maxLength === 'number' && length > schema.maxLength) ||
      (typeof schema.pattern === 'string' && !new RegExp(schema.pattern).test(value))
    )
      return false;
  } else if (schema.type !== undefined) throw new Error('UNSUPPORTED_CANDIDATE_SCHEMA');
  return true;
}

function jsonDocument(value: unknown, schema: Schema, maximum: number, error: string): unknown {
  let serialized: string;
  try {
    serialized = typeof value === 'string' ? value : JSON.stringify(value);
  } catch {
    throw new Error(error);
  }
  if (typeof serialized !== 'string') throw new Error(error);
  if (Buffer.byteLength(serialized) > maximum) throw new Error('CANDIDATE_TOO_LARGE');
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized) as unknown;
  } catch {
    throw new Error(error);
  }
  if (!matches(parsed, schema, schema)) throw new Error(error);
  return parsed;
}

export function validateCandidate(
  input: { content: string; references: unknown; progress: unknown },
  context: CandidateContext,
) {
  if (
    !Number.isSafeInteger(context.maxContentBytes) ||
    context.maxContentBytes <= 0 ||
    !Number.isSafeInteger(context.maxJsonBytes) ||
    context.maxJsonBytes <= 0
  )
    throw new Error('INVALID_CANDIDATE_LIMITS');
  if (
    !record(input) ||
    Object.keys(input).some((key) => !['content', 'references', 'progress'].includes(key)) ||
    typeof input.content !== 'string'
  )
    throw new Error('INVALID_CANDIDATE');
  if (Buffer.byteLength(input.content) > context.maxContentBytes)
    throw new Error('CANDIDATE_TOO_LARGE');
  const references = jsonDocument(
    input.references,
    referencesSchema,
    context.maxJsonBytes,
    'INVALID_REFERENCES',
  ) as ReferencesDocument;
  const progress = jsonDocument(
    input.progress,
    progressSchema,
    context.maxJsonBytes,
    'INVALID_PROGRESS',
  ) as ProgressDocument;
  if (progress.requirementRevisionId !== context.requirementRevisionId)
    throw new Error('REQUIREMENT_REVISION_MISMATCH');
  if (
    progress.outline.length !== context.outline.length ||
    progress.outline.some(
      (section, index) =>
        section.id !== context.outline[index].id ||
        section.title.normalize('NFC') !== context.outline[index].title.normalize('NFC'),
    )
  )
    throw new Error('OUTLINE_MISMATCH');
  if (
    new Set(progress.outline.map((section) => section.id)).size !== progress.outline.length ||
    new Set(progress.outline.map((section) => section.title.normalize('NFC').toLowerCase()))
      .size !== progress.outline.length
  )
    throw new Error('DUPLICATE_SECTION');
  const packetReferences = new Map(
    context.references.map((reference) => [reference.id, reference]),
  );
  const referenceIds = new Set<string>();
  for (const reference of references.references) {
    if (referenceIds.has(reference.id)) throw new Error('DUPLICATE_REFERENCE');
    referenceIds.add(reference.id);
    const supplied = packetReferences.get(reference.packetReferenceId);
    if (!supplied) throw new Error('UNKNOWN_REFERENCE');
    // A worker locator is data, not authority to fetch or trust another URL.
    if (reference.locator !== supplied.locator) throw new Error('UNTRUSTED_REFERENCE_LOCATOR');
    if (reference.title !== supplied.title) throw new Error('UNTRUSTED_REFERENCE_TITLE');
  }
  for (const issue of progress.openIssues)
    if (!context.criterionIds.includes(issue.criterionId)) throw new Error('UNKNOWN_CRITERION');
  const document = parseContentMarkdown(input.content);
  for (const id of document.citationIds)
    if (!referenceIds.has(id)) throw new Error('UNKNOWN_REFERENCE');
  let previousIndex = -1;
  const sections = document.sections.map((section) => {
    const index = progress.outline.findIndex(
      (expected) => expected.title.normalize('NFC') === section.title,
    );
    if (index < 0) throw new Error('UNKNOWN_SECTION');
    if (index <= previousIndex) throw new Error('SECTION_ORDER_MISMATCH');
    previousIndex = index;
    return { ...section, id: progress.outline[index].id };
  });
  const completed = new Set<string>();
  for (const claim of progress.completedSections) {
    if (completed.has(claim.id)) throw new Error('DUPLICATE_SECTION');
    completed.add(claim.id);
    const section = sections.find((section) => section.id === claim.id);
    if (!section || section.contentHash !== claim.contentHash)
      throw new Error('SECTION_HASH_MISMATCH');
  }
  const candidate: CandidateContent = { content: input.content, references, progress };
  return {
    ...candidate,
    document,
    sections,
    wordCount: document.wordCount,
    complete:
      sections.length === progress.outline.length &&
      progress.outline.every((section) => completed.has(section.id)),
  };
}
