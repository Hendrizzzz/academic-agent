import { useState } from 'react';
import { STATE_LABEL } from './model.ts';
import type { FolioView } from './model.ts';

export interface FolioProps {
  folio: FolioView;
  previewSrc: (string | undefined)[];
  onOpenFile: (artifactId: string) => void;
  onRevision: (notes: string) => void;
  onPause: () => void;
  onResume: () => void;
  onAbort: () => void;
  notice?: string | undefined;
}

export function Folio({ folio, previewSrc, onOpenFile, onRevision, onPause, onResume, onAbort, notice }: FolioProps) {
  const [notes, setNotes] = useState('');
  const { work, artifact } = folio;
  const report = artifact?.report;
  const ready = artifact?.readiness === 'PREPARED_PRIVATE';
  return (
    <article className="folio" aria-label="Folio" data-testid="folio">
      <header>
        <h2>{work.requirementRevisionId}</h2>
        <span className={`chip state-${work.state}`} data-testid="folio-state">
          {STATE_LABEL[work.state] ?? work.state}
        </span>
      </header>
      {notice ? (
        <p role="status" className="notice" data-testid="notice">
          {notice}
        </p>
      ) : null}
      {folio.revision ? (
        <p className="revision-note" data-testid="revision-note">
          Revision request: {folio.revision.notes}
        </p>
      ) : null}
      {artifact ? (
        <>
          <section aria-label="Artifact" className="artifact">
            <p data-testid="readiness" data-readiness={artifact.readiness}>
              {ready ? 'Prepared privately. Review is optional; nothing has been submitted.' : 'Draft, not ready. Unresolved items are listed below.'}
            </p>
            <p className="hash">
              Version <code data-testid="artifact-id">{artifact.artifactId}</code>
              <br />
              SHA-256 <code data-testid="artifact-hash">{artifact.sha256}</code>
            </p>
            <button type="button" onClick={() => onOpenFile(artifact.artifactId)}>
              Open the editable file
            </button>
          </section>
          <section aria-label="Preview" className="preview">
            <h3>Rendered pages</h3>
            {artifact.previewPages === 0 ? (
              <p data-testid="preview-unavailable">Preview unavailable for this version.</p>
            ) : (
              <ol className="pages">
                {previewSrc.map((src, index) => (
                  <li key={index}>{src ? <img data-testid="preview-page" alt={`Page ${index + 1} of the rendered document`} src={src} /> : <span>Loading page {index + 1}…</span>}</li>
                ))}
              </ol>
            )}
          </section>
          {report ? (
            <section aria-label="Checks" className="checks">
              <h3>Checks and known gaps</h3>
              <p data-testid="checks-summary">
                {report.checks.pass} passed, {report.checks.fail} failed, {report.checks.unknown} unknown.
              </p>
              <ul data-testid="criteria">
                {report.criteria.map((criterion) => (
                  <li key={criterion.id} data-status={criterion.status}>
                    <strong>{criterion.id}</strong> {criterion.status}
                    {criterion.mandatory ? '' : ' (advisory)'} - {criterion.reason}
                  </li>
                ))}
              </ul>
              {report.unresolved.length ? <p data-testid="unresolved">Unresolved: {report.unresolved.join(', ')}</p> : null}
              <ul data-testid="limitations">
                {report.limitations.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : (
        <p data-testid="no-artifact">No artifact yet. {work.nextAction ? `Next: ${work.nextAction.toLowerCase().replaceAll('_', ' ')}.` : ''}</p>
      )}
      <section aria-label="Controls" className="controls">
        <button type="button" onClick={onPause} disabled={['PAUSED', 'CANCELLED'].includes(work.state)}>
          Pause
        </button>
        <button type="button" onClick={onResume} disabled={work.state !== 'PAUSED'}>
          Resume
        </button>
        <button type="button" onClick={onAbort} disabled={['CANCELLED'].includes(work.state)}>
          Abort
        </button>
      </section>
      {artifact ? (
        <form
          className="revision"
          onSubmit={(event) => {
            event.preventDefault();
            if (notes.trim()) {
              onRevision(notes.trim());
              setNotes('');
            }
          }}
        >
          <label htmlFor="notes">Request a revision (optional)</label>
          <textarea id="notes" value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} />
          <button type="submit" disabled={!notes.trim()}>
            Create revision order
          </button>
        </form>
      ) : null}
    </article>
  );
}
