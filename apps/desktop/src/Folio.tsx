import { useState } from 'react';
import { STATE_LABEL, dueText, itemTitle, reasonText } from './model.ts';
import type { FolioView } from './model.ts';

export interface FolioProps {
  folio: FolioView;
  previewSrc: (string | undefined)[];
  onOpenFile: (artifactId: string) => void;
  onRevision: (notes: string) => void;
  onPause: () => void;
  onResume: () => void;
  onAbort: () => void;
  onBack: () => void;
  notice?: string | undefined;
}

export function Folio({ folio, previewSrc, onOpenFile, onRevision, onPause, onResume, onAbort, onBack, notice }: FolioProps) {
  const [notes, setNotes] = useState('');
  const [asking, setAsking] = useState(false);
  const { work, artifact } = folio;
  const report = artifact?.report;
  const ready = artifact?.readiness === 'PREPARED_PRIVATE';
  const title = itemTitle({ assignment: folio.assignment, action: folio.revision ? 'revise' : 'prepare' });
  const due = dueText(folio.assignment?.due ?? null);
  const note = reasonText(work.state, work.reason);
  const criteria = [...(report?.criteria ?? [])].sort((a, b) => rank(a.status) - rank(b.status));
  const paused = work.state === 'PAUSED';
  const stopped = work.state === 'CANCELLED';
  return (
    <article className="folio" aria-label="Folio" data-testid="folio">
      <header className="folio-head">
        <button type="button" className="ghost back" onClick={onBack}>
          ← Today
        </button>
        <div className="folio-title">
          <h1>{title}</h1>
          <p className="card-meta">{[folio.assignment?.course, due].filter(Boolean).join(' · ') || 'No due date'}</p>
        </div>
        <span className={`chip state-${work.state}`} data-testid="folio-state">
          {STATE_LABEL[work.state] ?? 'Working'}
        </span>
      </header>
      {notice ? (
        <p role="status" className="banner info" data-testid="notice">
          {notice}
        </p>
      ) : null}
      {folio.findings?.plantedInstructions.length ? (
        <div className="banner warn" role="note" data-testid="planted-instructions">
          <strong>The activity sheet seems to contain a hidden test for AI-written work.</strong> The agent did not follow it:
          <ul>
            {folio.findings.plantedInstructions.map((line) => (
              <li key={line}>"{line}"</li>
            ))}
          </ul>
          Check with your teacher if it is a real requirement.
        </div>
      ) : null}
      {folio.findings?.aiPolicy && ['FORBIDDEN', 'DISCLOSE'].includes(folio.findings.aiPolicy.rule) ? (
        <p className="banner" data-testid="ai-policy">
          {folio.findings.aiPolicy.rule === 'FORBIDDEN' ? 'The activity sheet restricts AI use' : 'The activity sheet asks you to declare AI use'}
          {folio.findings.aiPolicy.quote ? `: "${folio.findings.aiPolicy.quote}"` : '.'}
          {folio.findings.aiPolicy.rule === 'DISCLOSE' ? ' Add an honest note before you turn it in.' : ''}
        </p>
      ) : null}
      {artifact?.editedByYou ? (
        <p className="banner info" data-testid="edited-by-you">
          You changed this file after the agent saved it. The preview and checks show the agent's version. Ask for changes and it works from your edited
          file, keeping your wording.
        </p>
      ) : null}
      {folio.revision ? (
        <p className="banner" data-testid="revision-note">
          Changes you asked for: {folio.revision.notes}
        </p>
      ) : null}
      <div className="folio-body">
        <section aria-label="Preview" className="preview">
          {!artifact ? (
            <div className="empty" data-testid="no-artifact">
              <h2>No document yet</h2>
              <p>{note ?? 'Your AI is working on it. It appears here as soon as it is written and checked.'}</p>
            </div>
          ) : artifact.previewPages === 0 ? (
            <div className="empty" data-testid="preview-unavailable">
              <h2>No preview for this version</h2>
              <p>The pages could not be drawn. Open the file to read it.</p>
            </div>
          ) : (
            <ol className="pages">
              {previewSrc.map((src, index) => (
                <li key={index}>
                  {src ? <img data-testid="preview-page" alt={`Page ${index + 1} of the document`} src={src} /> : <span className="page-loading">Loading page {index + 1}…</span>}
                </li>
              ))}
            </ol>
          )}
        </section>
        <aside className="folio-side">
          {artifact ? (
            <section className="panel" aria-label="Status">
              <p data-testid="readiness" data-readiness={artifact.readiness} className={ready ? 'status ok' : 'status warn'}>
                {ready
                  ? 'Prepared and kept private. Review is optional; nothing has been submitted.'
                  : 'Draft, not ready yet. The open points are listed below; nothing has been submitted.'}
              </p>
              <div className="actions">
                <button type="button" className="primary" onClick={() => onOpenFile(artifact.artifactId)}>
                  Open the editable file
                </button>
                <button type="button" onClick={() => setAsking((open) => !open)} aria-expanded={asking}>
                  Request changes
                </button>
              </div>
              {asking ? (
                <form
                  className="revision"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (notes.trim()) {
                      onRevision(notes.trim());
                      setNotes('');
                      setAsking(false);
                    }
                  }}
                >
                  <label htmlFor="notes">What should change?</label>
                  <textarea id="notes" value={notes} onChange={(event) => setNotes(event.target.value)} rows={4} placeholder="For example: shorten the introduction and keep the table." />
                  <button type="submit" className="primary" disabled={!notes.trim()}>
                    Send to your AI
                  </button>
                </form>
              ) : null}
            </section>
          ) : (
            <section className="panel" aria-label="Status">
              <p className="status">{note ?? 'In progress. Nothing is needed from you.'}</p>
            </section>
          )}
          {report ? (
            <section className="panel" aria-label="Checks">
              <h2>Checks</h2>
              <p data-testid="checks-summary" className="checks-line">
                {report.checks.pass} passed, {report.checks.fail} failed, {report.checks.unknown} not checked.
              </p>
              <ul className="criteria" data-testid="criteria">
                {criteria.map((criterion) => (
                  <li key={criterion.id} data-status={criterion.status}>
                    <span className={`mark mark-${criterion.status}`} aria-hidden="true">
                      {criterion.status === 'PASS' ? '✓' : criterion.status === 'FAIL' ? '!' : '?'}
                    </span>
                    <span>
                      {criterion.description ? sentence(criterion.description) : sentence(criterion.reason)}
                      {criterion.description && criterion.status !== 'PASS' ? <span className="muted small"> {sentence(criterion.reason)}</span> : null}
                      {criterion.mandatory ? '' : ' (advice only)'}
                      <span className="sr-only"> {criterion.status === 'PASS' ? 'passed' : criterion.status === 'FAIL' ? 'failed' : 'not checked'}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <ul className="limitations muted" data-testid="limitations">
                {report.limitations.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          ) : null}
          <section className="panel" aria-label="Controls">
            <div className="actions">
              {paused ? (
                <button type="button" onClick={onResume}>
                  Resume
                </button>
              ) : (
                <button type="button" onClick={onPause} disabled={stopped}>
                  Pause
                </button>
              )}
              <button type="button" className="danger" onClick={onAbort} disabled={stopped}>
                Cancel this work
              </button>
            </div>
          </section>
          {artifact ? (
            <details className="panel technical">
              <summary>Technical details</summary>
              <dl>
                <dt>Version</dt>
                <dd>
                  <code data-testid="artifact-id">{artifact.artifactId}</code>
                </dd>
                <dt>SHA-256</dt>
                <dd>
                  <code data-testid="artifact-hash">{artifact.sha256}</code>
                </dd>
                {report?.unresolved.length ? (
                  <>
                    <dt>Open points</dt>
                    <dd data-testid="unresolved">{report.unresolved.join(', ')}</dd>
                  </>
                ) : null}
              </dl>
            </details>
          ) : null}
        </aside>
      </div>
    </article>
  );
}

function rank(status: string): number {
  return status === 'FAIL' ? 0 : status === 'UNKNOWN' ? 1 : 2;
}

function sentence(raw: string): string {
  const text = raw.replace(/the candidate text/g, 'the document').replace(/candidate/g, 'document');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) + (/[.!?]$/.test(text) ? '' : '.') : '';
}
