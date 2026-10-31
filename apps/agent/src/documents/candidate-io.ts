import {
  closeSync,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { validateCandidate } from './candidate.ts';
import type { CandidateContext } from './candidate.ts';
import { parseContentMarkdown } from './content-markdown.ts';
import { renameWithRetry } from '../store/files.ts';
import type {
  ProgressDocument,
  ReferencesDocument,
} from '../../../../packages/contracts/src/candidate.ts';

// Engine-mediated candidate IO. The worker never holds a file handle: it returns
// section text, and only this module writes the three candidate files into the
// private per-work-order directory. Completed-section hashes are always derived by
// the trusted parser from the bytes actually stored, never taken from the worker.

const FILES = ['content.md', 'references.json', 'progress.json'] as const;
const idPattern = /^[A-Za-z0-9_-]{1,96}$/;

export interface CandidateStore {
  readonly directory: string;
}

export interface CandidateState {
  readonly content: string;
  readonly references: ReferencesDocument;
  readonly progress: ProgressDocument;
  readonly completedSectionIds: readonly string[];
  readonly complete: boolean;
}

function assertPlainDirectory(path: string) {
  const stat = lstatSync(path);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('CANDIDATE_PATH_REFUSED');
}

// <profile>/workspaces/<workOrderId>/candidate. No component may be a symlink or
// junction, and the id is a fixed-shape token so it cannot traverse.
export function candidateStore(profileRoot: string, workOrderId: string): CandidateStore {
  if (typeof workOrderId !== 'string' || !idPattern.test(workOrderId))
    throw new Error('CANDIDATE_PATH_REFUSED');
  assertPlainDirectory(profileRoot);
  let directory = profileRoot;
  for (const part of ['workspaces', workOrderId, 'candidate']) {
    directory = join(directory, part);
    if (existsSync(directory)) assertPlainDirectory(directory);
    else mkdirSync(directory, { mode: 0o700 });
  }
  return Object.freeze({ directory });
}

function readRegular(path: string, maximum: number): string | undefined {
  let stat;
  try {
    stat = lstatSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size > maximum)
    throw new Error('CANDIDATE_PATH_REFUSED');
  return readFileSync(path, 'utf8');
}

function writeAtomic(path: string, text: string) {
  const temporary = join(dirname(path), `.${randomUUID()}.tmp`);
  try {
    writeFileSync(temporary, text, { flag: 'wx', mode: 0o600 });
    const descriptor = openSync(temporary, 'r+');
    try {
      fsyncSync(descriptor);
    } finally {
      closeSync(descriptor);
    }
    renameWithRetry(temporary, path);
  } finally {
    if (existsSync(temporary)) unlinkSync(temporary);
  }
}

// Returns undefined when nothing was checkpointed yet. A partially written or
// tampered set (missing file, fabricated hash, unknown section) throws.
export function loadCandidate(
  store: CandidateStore,
  context: CandidateContext,
): CandidateState | undefined {
  const [content, references, progress] = FILES.map((name) =>
    readRegular(join(store.directory, name), name === 'content.md' ? context.maxContentBytes : context.maxJsonBytes),
  );
  if (content === undefined && references === undefined && progress === undefined) return undefined;
  if (content === undefined || references === undefined || progress === undefined)
    throw new Error('CANDIDATE_INCOMPLETE_CHECKPOINT');
  const result = validateCandidate({ content, references, progress }, context);
  // A crash between the ordered atomic writes can leave content ahead of the
  // progress marker. Bytes beyond the last completed section are an uncommitted
  // tail: never trusted, never counted, and replaced by the next commit.
  const committed = result.sections.filter((section) =>
    result.progress.completedSections.some((claim) => claim.id === section.id),
  );
  const end = committed.length ? Math.max(...committed.map((section) => section.endByteExclusive)) : 0;
  const trimmed = Buffer.from(content).subarray(0, end).toString('utf8');
  return Object.freeze({
    content: trimmed,
    references: result.references,
    progress: result.progress,
    completedSectionIds: result.progress.completedSections.map((section) => section.id),
    complete: result.complete,
  });
}

// Appends exactly one outline section. Re-submitting a completed section (as a
// fresh session resuming from a checkpoint might) is refused, never duplicated.
export function commitSection(
  store: CandidateStore,
  context: CandidateContext,
  input: {
    sectionId: string;
    markdown: string;
    references: ReferencesDocument;
    openIssues?: ProgressDocument['openIssues'];
    nextAction?: string;
  },
): CandidateState {
  const entry = context.outline.find((section) => section.id === input.sectionId);
  if (!entry) throw new Error('UNKNOWN_SECTION');
  const existing = loadCandidate(store, context);
  if (existing?.completedSectionIds.includes(input.sectionId)) throw new Error('DUPLICATE_SECTION');
  // The submitted bytes must be exactly one section whose heading is this outline title.
  const parsed = parseContentMarkdown(input.markdown);
  if (parsed.sections.length !== 1 || parsed.sections[0].title !== entry.title.normalize('NFC'))
    throw new Error('SECTION_HEADING_MISMATCH');
  const separator = existing && !existing.content.endsWith('\n') ? '\n' : '';
  const content = (existing?.content ?? '') + separator + input.markdown;
  const candidate = {
    content,
    references: input.references,
    progress: {
      schemaVersion: 1 as const,
      requirementRevisionId: context.requirementRevisionId,
      outline: context.outline.map(({ id, title }) => ({ id, title })),
      completedSections: [] as { id: string; contentHash: string }[],
      openIssues: input.openIssues ?? existing?.progress.openIssues ?? [],
      lastStage: 'PREPARING' as const,
      nextAction: input.nextAction ?? existing?.progress.nextAction ?? 'Continue the next outline section',
    },
  };
  // Hashes come from the trusted parser over the stored bytes (validated again below).
  const document = parseContentMarkdown(content);
  candidate.progress.completedSections = document.sections.map((section) => {
    const outlineEntry = context.outline.find(
      (expected) => expected.title.normalize('NFC') === section.title,
    );
    if (!outlineEntry) throw new Error('UNKNOWN_SECTION');
    return { id: outlineEntry.id, contentHash: section.contentHash };
  });
  const validated = validateCandidate(candidate, context);
  // Checkpoint order: references, content, progress last; each write is atomic.
  writeAtomic(join(store.directory, 'references.json'), JSON.stringify(input.references) + '\n');
  writeAtomic(join(store.directory, 'content.md'), content);
  writeAtomic(join(store.directory, 'progress.json'), JSON.stringify(candidate.progress) + '\n');
  return Object.freeze({
    content,
    references: validated.references,
    progress: validated.progress,
    completedSectionIds: validated.progress.completedSections.map((section) => section.id),
    complete: validated.complete,
  });
}
