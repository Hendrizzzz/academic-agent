import { useEffect, useId, useRef, useState } from 'react';
import type { DragEvent, FormEvent } from 'react';
import './AddAssignment.css';

export interface AddAssignmentInput {
  title: string;
  course: string;
  due: string;
  instructions: string;
  rubric: string;
}

export interface AddAssignmentProps {
  onSubmit: (input: AddAssignmentInput) => Promise<void>;
  onCancel: () => void;
}

export interface InstructionsFileLike {
  readonly name: string;
  readonly size: number;
  readonly type?: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export type AddAssignmentField = keyof AddAssignmentInput;
export type FieldErrors = Partial<Record<AddAssignmentField, string>>;

export interface ValidationResult {
  valid: boolean;
  value: AddAssignmentInput;
  errors: FieldErrors;
}

export type FileReadResult =
  | { ok: true; text: string }
  | { ok: false; error: string };

export type SubmitFormResult =
  | { status: 'invalid'; errors: FieldErrors }
  | { status: 'submitted'; value: AddAssignmentInput }
  | { status: 'failed'; error: string };

export const ADD_ASSIGNMENT_LIMITS = {
  titleMaxChars: 180,
  courseMaxChars: 120,
  instructionsMaxChars: 24_000,
  rubricMaxChars: 8_000,
  maxFileBytes: 32 * 1024,
} as const;

const ALLOWED_MIME_TYPES = new Set([
  '',
  'text/plain',
  'text/markdown',
  'text/x-markdown',
  'application/octet-stream',
]);

const DEFAULT_SUBMIT_ERROR = 'Could not save the assignment. Try again.';

const INITIAL_FORM: AddAssignmentInput = {
  title: '',
  course: '',
  due: '',
  instructions: '',
  rubric: '',
};

function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}

function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function validateAssignmentInput(input: AddAssignmentInput): ValidationResult {
  const value: AddAssignmentInput = {
    title: input.title.trim(),
    course: input.course.trim(),
    due: input.due.trim(),
    instructions: normalizeLineEndings(input.instructions).trim(),
    rubric: normalizeLineEndings(input.rubric).trim(),
  };

  const errors: FieldErrors = {};

  if (value.title.length === 0) {
    errors.title = 'Enter an assignment title.';
  } else if (value.title.length > ADD_ASSIGNMENT_LIMITS.titleMaxChars) {
    errors.title = `Title must be ${ADD_ASSIGNMENT_LIMITS.titleMaxChars} characters or fewer.`;
  }

  if (value.course.length > ADD_ASSIGNMENT_LIMITS.courseMaxChars) {
    errors.course = `Course must be ${ADD_ASSIGNMENT_LIMITS.courseMaxChars} characters or fewer.`;
  }

  if (value.due.length > 0 && !isValidIsoDate(value.due)) {
    errors.due = 'Enter a valid due date as YYYY-MM-DD, or leave it blank.';
  }

  if (value.instructions.length === 0) {
    errors.instructions = 'Enter or load the assignment instructions.';
  } else if (value.instructions.length > ADD_ASSIGNMENT_LIMITS.instructionsMaxChars) {
    errors.instructions = 'Instructions must be 24,000 characters or fewer.';
  }

  if (value.rubric.length > ADD_ASSIGNMENT_LIMITS.rubricMaxChars) {
    errors.rubric = 'Rubric must be 8,000 characters or fewer.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    value,
    errors,
  };
}

function hasAllowedExtension(name: string): boolean {
  const leaf = name.split(/[\\/]/).pop() ?? '';
  return /\.(txt|md)$/i.test(leaf);
}

function hasAllowedMimeType(mimeType: string | undefined): boolean {
  const normalized = (mimeType ?? '').split(';')[0]!.trim().toLowerCase();
  return ALLOWED_MIME_TYPES.has(normalized);
}

export async function readInstructionsFiles(
  files: ArrayLike<InstructionsFileLike> | null | undefined,
): Promise<FileReadResult> {
  if (!files || files.length === 0) {
    return { ok: false, error: 'Choose or drop a UTF-8 .txt or .md file.' };
  }
  if (files.length > 1) {
    return { ok: false, error: 'Choose or drop one .txt or .md file at a time.' };
  }

  const file = files[0]!;
  if (!hasAllowedExtension(file.name) || !hasAllowedMimeType(file.type)) {
    return { ok: false, error: 'Only UTF-8 .txt and .md files are supported.' };
  }

  if (file.size > ADD_ASSIGNMENT_LIMITS.maxFileBytes) {
    return {
      ok: false,
      error: 'That file is larger than 32 KiB. Use a smaller .txt or .md file, or paste the instructions.',
    };
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    return {
      ok: false,
      error: 'Could not read that file. Try choosing it again or paste the instructions.',
    };
  }

  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength > ADD_ASSIGNMENT_LIMITS.maxFileBytes) {
    return {
      ok: false,
      error: 'That file is larger than 32 KiB. Use a smaller .txt or .md file, or paste the instructions.',
    };
  }

  if (bytes.includes(0)) {
    return {
      ok: false,
      error: 'That file does not look like plain UTF-8 text. Use a UTF-8 .txt or .md file.',
    };
  }

  let decoded: string;
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return {
      ok: false,
      error: 'That file is not valid UTF-8 text. Save it as UTF-8 .txt or .md and try again.',
    };
  }

  const withoutBom = decoded.startsWith('\uFEFF') ? decoded.slice(1) : decoded;
  const normalized = normalizeLineEndings(withoutBom);

  if (normalized.trim().length === 0) {
    return {
      ok: false,
      error: 'That file is empty. Choose a file with instructions or paste them directly.',
    };
  }

  if (normalized.trim().length > ADD_ASSIGNMENT_LIMITS.instructionsMaxChars) {
    return {
      ok: false,
      error: 'That file has more than 24,000 characters. Shorten it or paste only the assignment instructions.',
    };
  }

  return { ok: true, text: normalized };
}

function containsPathOrStack(message: string): boolean {
  return (
    /[\r\n]/.test(message) ||
    /[A-Za-z]:[\\/]/.test(message) ||
    /\\\\[^\\]+\\/.test(message) ||
    /file:\/\//i.test(message) ||
    /(?:^|[\s('"`])\/(?:Users|home|var|tmp|etc|opt|usr|Volumes|private|root|mnt|srv)\b/i.test(message) ||
    /\bat\s+\S+\s*\(/.test(message)
  );
}

export function formatSubmitError(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message.trim();
    if (message.length > 0 && message.length <= 240 && !containsPathOrStack(message)) {
      return message;
    }
  }
  return DEFAULT_SUBMIT_ERROR;
}

export async function submitAssignmentForm(
  input: AddAssignmentInput,
  onSubmit: (input: AddAssignmentInput) => Promise<void>,
): Promise<SubmitFormResult> {
  const validation = validateAssignmentInput(input);
  if (!validation.valid) {
    return { status: 'invalid', errors: validation.errors };
  }

  try {
    await onSubmit(validation.value);
    return { status: 'submitted', value: validation.value };
  } catch (error) {
    return { status: 'failed', error: formatSubmitError(error) };
  }
}

function isFileDrag(dataTransfer: DataTransfer | null): boolean {
  if (!dataTransfer) return false;
  if (dataTransfer.files && dataTransfer.files.length > 0) return true;
  if (dataTransfer.types) {
    for (let index = 0; index < dataTransfer.types.length; index++) {
      if (dataTransfer.types[index] === 'Files') return true;
    }
  }
  return false;
}

export function AddAssignment({ onSubmit, onCancel }: AddAssignmentProps) {
  const idPrefix = useId();
  const [form, setForm] = useState<AddAssignmentInput>(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileStatus, setFileStatus] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);

  const mountedRef = useRef(true);
  const submittingRef = useRef(false);
  const fileLoadSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const titleId = `${idPrefix}-title`;
  const courseId = `${idPrefix}-course`;
  const dueId = `${idPrefix}-due`;
  const instructionsId = `${idPrefix}-instructions`;
  const fileInputId = `${idPrefix}-instructions-file`;
  const rubricId = `${idPrefix}-rubric`;

  function updateField(field: AddAssignmentField, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    if (field === 'instructions') {
      setFileError(null);
      setFileStatus(null);
    }
    if (submitError) {
      setSubmitError(null);
    }
  }

  async function handleLoadFiles(files: ArrayLike<InstructionsFileLike> | null | undefined) {
    if (isSubmitting) return;
    const seq = ++fileLoadSeqRef.current;
    setFileError(null);
    setFileStatus(null);

    const result = await readInstructionsFiles(files);
    if (!mountedRef.current || seq !== fileLoadSeqRef.current) return;

    if (!result.ok) {
      setFileError(result.error);
      return;
    }

    setForm((current) => ({ ...current, instructions: result.text }));
    setFieldErrors((current) => {
      if (!current.instructions) return current;
      const next = { ...current };
      delete next.instructions;
      return next;
    });
    setFileStatus('Loaded instructions from the file.');
    setSubmitError(null);
  }

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    if (!isFileDrag(event.dataTransfer)) return;
    event.preventDefault();
    if (!isSubmitting) {
      setIsDragActive(true);
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (!isFileDrag(event.dataTransfer)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = isSubmitting ? 'none' : 'copy';
    if (!isSubmitting && !isDragActive) {
      setIsDragActive(true);
    }
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDragActive(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    if (!isFileDrag(event.dataTransfer)) return;
    event.preventDefault();
    setIsDragActive(false);
    if (isSubmitting) return;
    void handleLoadFiles(event.dataTransfer.files);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;

    const validation = validateAssignmentInput(form);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      setSubmitError(null);
      return;
    }

    submittingRef.current = true;
    setFieldErrors({});
    setSubmitError(null);
    setIsSubmitting(true);

    const result = await submitAssignmentForm(validation.value, onSubmit);
    submittingRef.current = false;
    if (!mountedRef.current) return;

    setIsSubmitting(false);

    if (result.status === 'invalid') {
      setFieldErrors(result.errors);
      return;
    }

    if (result.status === 'failed') {
      setSubmitError(result.error);
    }
  }

  const titleCount = form.title.trim().length;
  const courseCount = form.course.trim().length;
  const instructionsCount = normalizeLineEndings(form.instructions).trim().length;
  const rubricCount = normalizeLineEndings(form.rubric).trim().length;

  return (
    <section className="add-assignment" aria-label="Add assignment" data-testid="add-assignment">
      <header className="add-assignment-header">
        <h2>Add assignment</h2>
        <p className="add-assignment-lead">
          Paste the prompt or drop a UTF-8 .txt or .md file so the workspace can prepare a private draft.
        </p>
      </header>

      {submitError ? (
        <p role="alert" className="add-assignment-alert" data-testid="submit-error">
          {submitError}
        </p>
      ) : null}

      <form className="add-assignment-form" noValidate onSubmit={(event) => void handleSubmit(event)}>
        <div className="add-assignment-field">
          <div className="add-assignment-label-row">
            <span className="add-assignment-label-group">
              <label htmlFor={titleId} className="add-assignment-label">
                Title
              </label>
              <span className="add-assignment-required" aria-hidden="true">
                *
              </span>
            </span>
            <span
              className={`add-assignment-counter${titleCount > ADD_ASSIGNMENT_LIMITS.titleMaxChars ? ' is-over' : ''}`}
            >
              {titleCount} / {ADD_ASSIGNMENT_LIMITS.titleMaxChars}
            </span>
          </div>
          <input
            id={titleId}
            name="title"
            type="text"
            className="add-assignment-input"
            value={form.title}
            required
            aria-required="true"
            aria-invalid={fieldErrors.title ? 'true' : undefined}
            aria-describedby={fieldErrors.title ? `${titleId}-error` : undefined}
            placeholder="e.g. Lab 3 Data Analysis Report"
            disabled={isSubmitting}
            onChange={(event) => updateField('title', event.target.value)}
          />
          {fieldErrors.title ? (
            <p id={`${titleId}-error`} role="alert" className="add-assignment-field-error">
              {fieldErrors.title}
            </p>
          ) : null}
        </div>

        <div className="add-assignment-row">
          <div className="add-assignment-field">
            <div className="add-assignment-label-row">
              <span className="add-assignment-label-group">
                <label htmlFor={courseId} className="add-assignment-label">
                  Course
                </label>
                <span className="add-assignment-optional">(optional)</span>
              </span>
              <span
                className={`add-assignment-counter${courseCount > ADD_ASSIGNMENT_LIMITS.courseMaxChars ? ' is-over' : ''}`}
              >
                {courseCount} / {ADD_ASSIGNMENT_LIMITS.courseMaxChars}
              </span>
            </div>
            <input
              id={courseId}
              name="course"
              type="text"
              className="add-assignment-input"
              value={form.course}
              aria-invalid={fieldErrors.course ? 'true' : undefined}
              aria-describedby={fieldErrors.course ? `${courseId}-error` : undefined}
              placeholder="e.g. BIO 204"
              disabled={isSubmitting}
              onChange={(event) => updateField('course', event.target.value)}
            />
            {fieldErrors.course ? (
              <p id={`${courseId}-error`} role="alert" className="add-assignment-field-error">
                {fieldErrors.course}
              </p>
            ) : null}
          </div>

          <div className="add-assignment-field">
            <div className="add-assignment-label-row">
              <span className="add-assignment-label-group">
                <label htmlFor={dueId} className="add-assignment-label">
                  Due date
                </label>
                <span className="add-assignment-optional">(optional)</span>
              </span>
            </div>
            <input
              id={dueId}
              name="due"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              className="add-assignment-input"
              value={form.due}
              aria-invalid={fieldErrors.due ? 'true' : undefined}
              aria-describedby={fieldErrors.due ? `${dueId}-hint ${dueId}-error` : `${dueId}-hint`}
              placeholder="YYYY-MM-DD"
              disabled={isSubmitting}
              onChange={(event) => updateField('due', event.target.value)}
            />
            <p id={`${dueId}-hint`} className="add-assignment-hint">
              Format: YYYY-MM-DD
            </p>
            {fieldErrors.due ? (
              <p id={`${dueId}-error`} role="alert" className="add-assignment-field-error">
                {fieldErrors.due}
              </p>
            ) : null}
          </div>
        </div>

        <div
          className={`add-assignment-field add-assignment-instructions-group${isDragActive ? ' is-drag-active' : ''}`}
          data-testid="instructions-dropzone"
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <div className="add-assignment-label-row">
            <span className="add-assignment-label-group">
              <label htmlFor={instructionsId} className="add-assignment-label">
                Instructions
              </label>
              <span className="add-assignment-required" aria-hidden="true">
                *
              </span>
            </span>
            <span
              className={`add-assignment-counter${instructionsCount > ADD_ASSIGNMENT_LIMITS.instructionsMaxChars ? ' is-over' : ''}`}
            >
              {instructionsCount.toLocaleString('en-US')} / 24,000
            </span>
          </div>

          <div className="add-assignment-file-bar">
            <p id={`${instructionsId}-hint`} className="add-assignment-hint">
              Paste instructions below, or drop one UTF-8 .txt or .md file (max 32 KiB).
            </p>
            <label
              htmlFor={fileInputId}
              className={`add-assignment-file-trigger${isSubmitting ? ' is-disabled' : ''}`}
            >
              <span>Choose .txt or .md file</span>
              <input
                id={fileInputId}
                type="file"
                accept=".txt,.md,text/plain,text/markdown"
                className="add-assignment-file-input"
                disabled={isSubmitting}
                onChange={(event) => {
                  const files = event.currentTarget.files;
                  void handleLoadFiles(files);
                  event.currentTarget.value = '';
                }}
              />
            </label>
          </div>

          {fileStatus ? (
            <p role="status" className="add-assignment-file-status" data-testid="file-status">
              {fileStatus}
            </p>
          ) : null}

          {fileError ? (
            <p role="alert" className="add-assignment-field-error" data-testid="file-error">
              {fileError}
            </p>
          ) : null}

          <textarea
            id={instructionsId}
            name="instructions"
            className="add-assignment-textarea"
            rows={8}
            value={form.instructions}
            required
            aria-required="true"
            aria-invalid={fieldErrors.instructions ? 'true' : undefined}
            aria-describedby={
              fieldErrors.instructions
                ? `${instructionsId}-hint ${instructionsId}-error`
                : `${instructionsId}-hint`
            }
            placeholder="Paste the assignment prompt, required sections, and formatting rules…"
            disabled={isSubmitting}
            onChange={(event) => updateField('instructions', event.target.value)}
          />
          {fieldErrors.instructions ? (
            <p id={`${instructionsId}-error`} role="alert" className="add-assignment-field-error">
              {fieldErrors.instructions}
            </p>
          ) : null}
        </div>

        <div className="add-assignment-field">
          <div className="add-assignment-label-row">
            <span className="add-assignment-label-group">
              <label htmlFor={rubricId} className="add-assignment-label">
                Rubric
              </label>
              <span className="add-assignment-optional">(optional)</span>
            </span>
            <span
              className={`add-assignment-counter${rubricCount > ADD_ASSIGNMENT_LIMITS.rubricMaxChars ? ' is-over' : ''}`}
            >
              {rubricCount.toLocaleString('en-US')} / 8,000
            </span>
          </div>
          <textarea
            id={rubricId}
            name="rubric"
            className="add-assignment-textarea"
            rows={4}
            value={form.rubric}
            aria-invalid={fieldErrors.rubric ? 'true' : undefined}
            aria-describedby={fieldErrors.rubric ? `${rubricId}-error` : undefined}
            placeholder="Optional grading criteria or checklist items…"
            disabled={isSubmitting}
            onChange={(event) => updateField('rubric', event.target.value)}
          />
          {fieldErrors.rubric ? (
            <p id={`${rubricId}-error`} role="alert" className="add-assignment-field-error">
              {fieldErrors.rubric}
            </p>
          ) : null}
        </div>

        <div className="add-assignment-actions">
          <button type="submit" className="add-assignment-btn-primary" disabled={isSubmitting}>
            {isSubmitting ? 'Saving assignment…' : 'Save assignment'}
          </button>
          <button type="button" className="add-assignment-btn-secondary" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
