import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentType } from 'react';

interface AddAssignmentInput {
  title: string;
  course: string;
  due: string;
  instructions: string;
  rubric: string;
}

interface AddAssignmentProps {
  onSubmit: (input: AddAssignmentInput) => Promise<void>;
  onCancel: () => void;
}

interface InstructionsFileLike {
  readonly name: string;
  readonly size: number;
  readonly type?: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

type FileReadResult = { ok: true; text: string } | { ok: false; error: string };

interface ValidationResult {
  valid: boolean;
  value: AddAssignmentInput;
  errors: Partial<Record<keyof AddAssignmentInput, string>>;
}

interface AddAssignmentModule {
  AddAssignment: ComponentType<AddAssignmentProps>;
  ADD_ASSIGNMENT_LIMITS: {
    readonly titleMaxChars: number;
    readonly courseMaxChars: number;
    readonly instructionsMaxChars: number;
    readonly rubricMaxChars: number;
    readonly maxFileBytes: number;
  };
  validateAssignmentInput: (input: AddAssignmentInput) => ValidationResult;
  readInstructionsFiles: (files: ArrayLike<InstructionsFileLike> | null | undefined) => Promise<FileReadResult>;
  formatSubmitError: (error: unknown) => string;
  submitAssignmentForm: (
    input: AddAssignmentInput,
    onSubmit: (input: AddAssignmentInput) => Promise<void>,
  ) => Promise<
    | { status: 'invalid'; errors: Partial<Record<keyof AddAssignmentInput, string>> }
    | { status: 'submitted'; value: AddAssignmentInput }
    | { status: 'failed'; error: string }
  >;
}

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..');
const tsxPath = resolve(repoRoot, 'apps/desktop/src/AddAssignment.tsx');
const cssPath = resolve(repoRoot, 'apps/desktop/src/AddAssignment.css');
const require = createRequire(import.meta.url);

let cachedModule: Promise<AddAssignmentModule> | undefined;

function loadAddAssignmentModule(): Promise<AddAssignmentModule> {
  if (!cachedModule) {
    cachedModule = (async () => {
      const reactPackages = new Set(['react', 'react/jsx-runtime', 'react/jsx-dev-runtime']);
      const result = await build({
        entryPoints: [tsxPath],
        bundle: true,
        write: false,
        format: 'esm',
        platform: 'node',
        jsx: 'automatic',
        loader: { '.css': 'empty' },
        plugins: [
          {
            name: 'resolve-local-react-urls',
            setup(pluginBuild) {
              pluginBuild.onResolve({ filter: /^react(\/.*)?$/ }, (args) => {
                if (!reactPackages.has(args.path)) return undefined;
                return { path: pathToFileURL(require.resolve(args.path)).href, external: true };
              });
            },
          },
        ],
      });
      const code = result.outputFiles[0]!.text;
      const moduleUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
      return (await import(moduleUrl)) as AddAssignmentModule;
    })();
  }
  return cachedModule;
}

function makeFile(
  content: string | Uint8Array,
  name: string,
  options: { type?: string; sizeOverride?: number; extraPath?: string } = {},
): InstructionsFileLike {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const file: InstructionsFileLike & { path?: string; webkitRelativePath?: string } = {
    name,
    size: options.sizeOverride ?? copy.byteLength,
    type: options.type ?? '',
    async arrayBuffer() {
      return copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength);
    },
  };
  if (options.extraPath) {
    file.path = options.extraPath;
    file.webkitRelativePath = options.extraPath;
  }
  return file;
}

test('add-assignment-security-isolation-and-dedicated-stylesheet', () => {
  assert.equal(existsSync(tsxPath), true, 'apps/desktop/src/AddAssignment.tsx must exist');
  assert.equal(existsSync(cssPath), true, 'apps/desktop/src/AddAssignment.css must exist');

  const tsx = readFileSync(tsxPath, 'utf8');
  assert.match(tsx, /import\s+['"]\.\/AddAssignment\.css['"]\s*;/);

  // No Node, IPC, external calls, file paths, or console logging.
  assert.doesNotMatch(tsx, /from\s+['"]node:/);
  assert.doesNotMatch(tsx, /\brequire\s*\(/);
  assert.doesNotMatch(tsx, /\bwindow\.academic\b/);
  assert.doesNotMatch(tsx, /\bipcRenderer\b|\belectron\b/i);
  assert.doesNotMatch(tsx, /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b/);
  assert.doesNotMatch(tsx, /\bconsole\./);
  assert.doesNotMatch(tsx, /\.webkitRelativePath\b|\bfile\.path\b/);

  const css = readFileSync(cssPath, 'utf8');
  assert.match(css, /prefers-color-scheme:\s*dark/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /@media/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test('add-assignment-renders-standalone-accessible-panel-and-labeled-form', async () => {
  const { AddAssignment } = await loadAddAssignmentModule();
  const html = renderToStaticMarkup(
    createElement(AddAssignment, {
      onSubmit: async () => {},
      onCancel: () => {},
    }),
  );

  assert.ok(html.includes('data-testid="add-assignment"'), 'Root standalone panel must have test id');

  // First heading is "Add assignment".
  const headingMatch = html.match(/<h([1-6])[^>]*>([^<]+)<\/h\1>/);
  assert.ok(headingMatch, 'Panel must render a heading');
  assert.equal(headingMatch[2], 'Add assignment');

  // Accessible labels linked to controls via matching for/id pairs with exact accessible names.
  for (const labelText of ['Title', 'Course', 'Due date', 'Instructions', 'Rubric']) {
    const labelRegex = new RegExp(`<label[^>]*for="([^"]+)"[^>]*>${labelText}</label>`);
    const labelMatch = html.match(labelRegex);
    assert.ok(labelMatch, `Expected accessible <label> with exact text "${labelText}"`);
    const controlId = labelMatch[1]!;
    assert.ok(
      html.includes(`id="${controlId}"`),
      `Expected form control with id="${controlId}" matching label "${labelText}"`,
    );
  }

  // File picker for .txt/.md and drag/drop area for instructions.
  assert.match(html, /<input[^>]*type="file"[^>]*accept="[^"]*\.txt[^"]*\.md/);
  assert.doesNotMatch(html, /<input[^>]*type="file"[^>]*multiple/);
  assert.ok(html.includes('data-testid="instructions-dropzone"'));

  // Submit button 'Save assignment' and Cancel button.
  assert.match(html, /<button[^>]*type="submit"[^>]*>Save assignment<\/button>/);
  assert.match(html, /<button[^>]*type="button"[^>]*>Cancel<\/button>/);
});

test('add-assignment-validates-all-fields-and-limits', async () => {
  const { ADD_ASSIGNMENT_LIMITS, validateAssignmentInput } = await loadAddAssignmentModule();

  assert.equal(ADD_ASSIGNMENT_LIMITS.titleMaxChars, 180);
  assert.equal(ADD_ASSIGNMENT_LIMITS.courseMaxChars, 120);
  assert.equal(ADD_ASSIGNMENT_LIMITS.instructionsMaxChars, 24_000);
  assert.equal(ADD_ASSIGNMENT_LIMITS.rubricMaxChars, 8_000);
  assert.equal(ADD_ASSIGNMENT_LIMITS.maxFileBytes, 32 * 1024);

  // Missing required fields fail.
  const emptyResult = validateAssignmentInput({
    title: '   ',
    course: '',
    due: '',
    instructions: '\n\t  ',
    rubric: '',
  });
  assert.equal(emptyResult.valid, false);
  assert.ok(emptyResult.errors.title);
  assert.ok(emptyResult.errors.instructions);
  assert.equal(emptyResult.errors.course, undefined);
  assert.equal(emptyResult.errors.due, undefined);
  assert.equal(emptyResult.errors.rubric, undefined);

  // Valid minimal payload (optional fields empty) passes.
  const minimal = validateAssignmentInput({
    title: '  Lab 3 Report  ',
    course: '   ',
    due: '',
    instructions: '  Write a summary of findings.\r\nInclude methods.  ',
    rubric: '  ',
  });
  assert.equal(minimal.valid, true);
  assert.deepEqual(minimal.value, {
    title: 'Lab 3 Report',
    course: '',
    due: '',
    instructions: 'Write a summary of findings.\nInclude methods.',
    rubric: '',
  });

  // Exact maximum character boundaries pass.
  const atMax = validateAssignmentInput({
    title: 't'.repeat(180),
    course: 'c'.repeat(120),
    due: '2024-02-29',
    instructions: 'i'.repeat(24_000),
    rubric: 'r'.repeat(8_000),
  });
  assert.equal(atMax.valid, true);
  assert.deepEqual(atMax.errors, {});

  // Over-limit boundaries fail.
  const overMax = validateAssignmentInput({
    title: 't'.repeat(181),
    course: 'c'.repeat(121),
    due: '2026-12-15',
    instructions: 'i'.repeat(24_001),
    rubric: 'r'.repeat(8_001),
  });
  assert.equal(overMax.valid, false);
  assert.ok(overMax.errors.title);
  assert.ok(overMax.errors.course);
  assert.equal(overMax.errors.due, undefined);
  assert.ok(overMax.errors.instructions);
  assert.ok(overMax.errors.rubric);

  // Due date format and calendar validation.
  for (const invalidDue of ['2026-2-5', '12/15/2026', '2025-02-29', '2026-02-30', '2026-13-01', '2026-00-10', 'tomorrow']) {
    const res = validateAssignmentInput({
      title: 'Essay',
      course: 'HIST 101',
      due: invalidDue,
      instructions: 'Write an essay.',
      rubric: '',
    });
    assert.equal(res.valid, false, `Expected "${invalidDue}" to be rejected`);
    assert.ok(res.errors.due, `Expected due error for "${invalidDue}"`);
  }
});

test('add-assignment-reads-single-utf8-txt-or-md-file-up-to-32-kib', async () => {
  const { readInstructionsFiles } = await loadAddAssignmentModule();

  // Valid UTF-8 .md file with CRLF and BOM and non-ASCII text.
  const mdFile = makeFile('\uFEFF# Prompt\r\nAnalyze café data — 100% reproducible.', 'prompt.MD', {
    type: 'text/markdown',
    extraPath: 'C:\\Users\\student\\Desktop\\secret\\prompt.MD',
  });
  const mdResult = await readInstructionsFiles([mdFile]);
  assert.equal(mdResult.ok, true);
  if (mdResult.ok) {
    assert.equal(mdResult.text, '# Prompt\nAnalyze café data — 100% reproducible.');
    assert.equal(mdResult.text.includes('C:\\Users'), false);
  }

  // Exact 32 KiB (32768 bytes) UTF-8 file using 2-byte characters (16384 chars = 32768 bytes) succeeds.
  const exact32KiBText = 'é'.repeat(16_384);
  assert.equal(new TextEncoder().encode(exact32KiBText).byteLength, 32_768);
  const exactResult = await readInstructionsFiles([makeFile(exact32KiBText, 'exact.txt', { type: 'text/plain' })]);
  assert.equal(exactResult.ok, true);

  // 32 KiB + 1 byte fails.
  const over32KiB = new Uint8Array(32_769).fill(0x61);
  const overBytesResult = await readInstructionsFiles([makeFile(over32KiB, 'too-big.txt', { type: 'text/plain' })]);
  assert.equal(overBytesResult.ok, false);
  if (!overBytesResult.ok) {
    assert.match(overBytesResult.error, /32\s*KiB/i);
  }

  // <= 32 KiB bytes but > 24000 characters fails character limit without truncating.
  const tooManyChars = 'a'.repeat(24_001);
  const overCharsResult = await readInstructionsFiles([makeFile(tooManyChars, 'long.txt', { type: 'text/plain' })]);
  assert.equal(overCharsResult.ok, false);
  if (!overCharsResult.ok) {
    assert.match(overCharsResult.error, /24,000/);
  }

  // Multiple files rejected.
  const multiResult = await readInstructionsFiles([
    makeFile('One', 'one.txt'),
    makeFile('Two', 'two.md'),
  ]);
  assert.equal(multiResult.ok, false);
  if (!multiResult.ok) {
    assert.match(multiResult.error, /one/i);
  }

  // Unsupported extension rejected without leaking path.
  const pdfResult = await readInstructionsFiles([
    makeFile('%PDF-1.7', 'C:\\Users\\student\\syllabus.pdf', { type: 'application/pdf' }),
  ]);
  assert.equal(pdfResult.ok, false);
  if (!pdfResult.ok) {
    assert.match(pdfResult.error, /\.txt.*\.md/i);
    assert.equal(pdfResult.error.includes('C:\\Users'), false);
  }

  // Invalid UTF-8 bytes rejected.
  const badUtf8 = new Uint8Array([0xff, 0xfe, 0x80, 0x41]);
  const badUtf8Result = await readInstructionsFiles([makeFile(badUtf8, 'broken.txt', { type: 'text/plain' })]);
  assert.equal(badUtf8Result.ok, false);
  if (!badUtf8Result.ok) {
    assert.match(badUtf8Result.error, /UTF-8/i);
  }

  // NUL byte binary masquerading as .txt rejected.
  const nulBinary = new Uint8Array([0x48, 0x69, 0x00, 0x21]);
  const nulResult = await readInstructionsFiles([makeFile(nulBinary, 'fake.txt', { type: 'text/plain' })]);
  assert.equal(nulResult.ok, false);

  // Real Web File API instance works end to end.
  const nativeFile = new File(['Section 1: Overview\nSection 2: Discussion'], 'assignment.txt', {
    type: 'text/plain;charset=utf-8',
  });
  const nativeResult = await readInstructionsFiles([nativeFile]);
  assert.deepEqual(nativeResult, { ok: true, text: 'Section 1: Overview\nSection 2: Discussion' });

  // Spoofed smaller file.size whose actual buffer exceeds 32 KiB is still rejected.
  const spoofed = makeFile(new Uint8Array(32_769).fill(0x61), 'spoofed.txt', {
    type: 'text/plain',
    sizeOverride: 128,
  });
  const spoofedResult = await readInstructionsFiles([spoofed]);
  assert.equal(spoofedResult.ok, false);

  // Unreadable file rejects gracefully without throwing.
  const unreadable: InstructionsFileLike = {
    name: 'unreadable.md',
    size: 42,
    type: 'text/markdown',
    async arrayBuffer() {
      throw new Error('Read failed');
    },
  };
  const unreadableResult = await readInstructionsFiles([unreadable]);
  assert.equal(unreadableResult.ok, false);

  // Empty / whitespace-only file rejected.
  const emptyFileResult = await readInstructionsFiles([makeFile('   \r\n  ', 'empty.md')]);
  assert.equal(emptyFileResult.ok, false);
});

test('add-assignment-handles-submit-success-validation-and-failure-without-path-leaks', async () => {
  const { formatSubmitError, submitAssignmentForm } = await loadAddAssignmentModule();

  // Safe error preserved; path-containing error sanitized.
  assert.equal(formatSubmitError(new Error('The engine is unavailable.')), 'The engine is unavailable.');
  const pathErr = formatSubmitError(new Error('ENOENT: open C:\\Users\\alice\\secret.json'));
  assert.equal(pathErr.includes('C:\\Users'), false);
  assert.equal(pathErr.includes('alice'), false);
  const unixPathErr = formatSubmitError(new Error('Failed writing /Users/alice/app/data.db'));
  assert.equal(unixPathErr.includes('/Users/alice'), false);

  // Invalid input never calls onSubmit.
  let called = 0;
  const invalidSubmit = await submitAssignmentForm(
    { title: '', course: '', due: 'bad-date', instructions: '', rubric: '' },
    async () => {
      called++;
    },
  );
  assert.equal(invalidSubmit.status, 'invalid');
  assert.equal(called, 0);

  // Valid input calls onSubmit with normalized values.
  let submittedPayload: AddAssignmentInput | undefined;
  const okSubmit = await submitAssignmentForm(
    {
      title: '  Problem Set 4 ',
      course: ' MATH 201 ',
      due: ' 2026-12-20 ',
      instructions: ' Solve questions 1 to 5.\r\nShow all work. ',
      rubric: ' 20 points per question. ',
    },
    async (input) => {
      submittedPayload = input;
    },
  );
  assert.equal(okSubmit.status, 'submitted');
  assert.deepEqual(submittedPayload, {
    title: 'Problem Set 4',
    course: 'MATH 201',
    due: '2026-12-20',
    instructions: 'Solve questions 1 to 5.\nShow all work.',
    rubric: '20 points per question.',
  });

  // Rejected onSubmit returns failed status with safe message instead of throwing.
  const failedSubmit = await submitAssignmentForm(
    {
      title: 'Problem Set 4',
      course: '',
      due: '',
      instructions: 'Solve questions 1 to 5.',
      rubric: '',
    },
    async () => {
      throw new Error('Could not reach the background engine.');
    },
  );
  assert.equal(failedSubmit.status, 'failed');
  if (failedSubmit.status === 'failed') {
    assert.equal(failedSubmit.error, 'Could not reach the background engine.');
  }
});
