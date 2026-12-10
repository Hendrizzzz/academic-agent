import { useEffect, useRef, useState } from 'react';

const ACCEPT = '.pdf,.docx,.txt,.md,.csv,.json';
const MAX_BYTES = 20 * 1024 * 1024;

export interface NewAssignment {
  title?: string;
  course?: string;
  due?: string;
  files: { name: string; bytes: Uint8Array }[];
}

// "Add assignment": the brief, the rubric and any readings, by drag and drop or the file picker.
export function AddAssignment({ onSubmit, onClose, inline = false }: { onSubmit: (input: NewAssignment) => Promise<string | undefined>; onClose?: () => void; inline?: boolean }) {
  const [files, setFiles] = useState<File[]>([]);
  const [title, setTitle] = useState('');
  const [course, setCourse] = useState('');
  const [due, setDue] = useState('');
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const picker = useRef<HTMLInputElement>(null);
  const first = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (inline) return;
    first.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inline, onClose]);

  const add = (list: FileList | null) => {
    if (!list) return;
    const chosen = [...files];
    for (const file of Array.from(list)) {
      if (file.size > MAX_BYTES) {
        setError(`"${file.name}" is larger than 20 MB.`);
        continue;
      }
      if (!chosen.some((entry) => entry.name.toLowerCase() === file.name.toLowerCase())) chosen.push(file);
    }
    setFiles(chosen.slice(0, 20));
    if (!title && chosen[0]) setTitle(chosen[0].name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
  };

  const form = (
    <form
      className="add-form"
      aria-label="Add assignment"
      onSubmit={async (event) => {
        event.preventDefault();
        if (files.length === 0) return setError('Add at least one file: the assignment brief.');
        setBusy(true);
        setError(undefined);
        const failure = await onSubmit({
          ...(title.trim() ? { title: title.trim() } : {}),
          ...(course.trim() ? { course: course.trim() } : {}),
          ...(due ? { due } : {}),
          files: await Promise.all(files.map(async (file) => ({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }))),
        });
        setBusy(false);
        if (failure) setError(failure);
        else {
          setFiles([]);
          setTitle('');
          setCourse('');
          setDue('');
        }
      }}
    >
      <div
        className={over ? 'drop over' : 'drop'}
        data-testid="drop-zone"
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          add(event.dataTransfer.files);
        }}
      >
        <p>
          <strong>Drop the assignment files here</strong>
          <br />
          <span className="muted small">The brief, the rubric and any readings. PDF, Word or text, up to 20 MB each.</span>
        </p>
        <button ref={first} type="button" onClick={() => picker.current?.click()}>
          Choose files
        </button>
        <input ref={picker} type="file" multiple accept={ACCEPT} hidden data-testid="file-input" onChange={(event) => add(event.target.files)} />
      </div>
      {files.length ? (
        <ul className="file-list" aria-label="Chosen files">
          {files.map((file) => (
            <li key={file.name}>
              <span>{file.name}</span>
              <button type="button" className="ghost small" onClick={() => setFiles(files.filter((entry) => entry !== file))} aria-label={`Remove ${file.name}`}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="fields">
        <label className="field">
          <span>Assignment name</span>
          <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} placeholder="Taken from the first file if empty" />
        </label>
        <label className="field">
          <span>Course (optional)</span>
          <input value={course} onChange={(event) => setCourse(event.target.value)} maxLength={200} />
        </label>
        <label className="field">
          <span>Due date (optional)</span>
          <input type="date" value={due} onChange={(event) => setDue(event.target.value)} />
        </label>
      </div>
      {error ? (
        <p role="alert" className="banner bad">
          {error}
        </p>
      ) : null}
      <div className="actions">
        <button type="submit" className="primary" disabled={busy || files.length === 0}>
          {busy ? 'Adding…' : 'Add assignment'}
        </button>
        {onClose ? (
          <button type="button" className="ghost" onClick={onClose}>
            {inline ? 'Skip for now' : 'Cancel'}
          </button>
        ) : null}
      </div>
    </form>
  );
  if (inline) return form;
  return (
    <div className="dialog-backdrop" onClick={(event) => event.target === event.currentTarget && onClose?.()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="add-heading">
        <h2 id="add-heading">Add assignment</h2>
        <p className="muted">Your AI reads everything you add here and starts right away.</p>
        {form}
      </div>
    </div>
  );
}
