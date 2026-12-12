import { useState } from 'react';
import { assignmentName, dueLabel } from './agenda.ts';
import { STATE_LABEL } from './model.ts';
import type { CriterionView, FolioView } from './model.ts';
import './Folio.css';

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

type ReportView = NonNullable<NonNullable<FolioView['artifact']>['report']>;

function criterionPriority(criterion: CriterionView): number {
  const statusRank = criterion.status === 'FAIL' ? 0 : criterion.status === 'UNKNOWN' ? 2 : 4;
  return statusRank + (criterion.mandatory ? 0 : 1);
}

export function sortCriteriaProblemsFirst(criteria: readonly CriterionView[]): CriterionView[] {
  return [...criteria].sort((left, right) => criterionPriority(left) - criterionPriority(right));
}

function countProblemCriteria(criteria: readonly CriterionView[]): number {
  return criteria.filter((criterion) => criterion.status !== 'PASS').length;
}

function hasCheckProblems(report: ReportView): boolean {
  return (
    report.checks.fail > 0 ||
    report.checks.unknown > 0 ||
    report.unresolved.length > 0 ||
    countProblemCriteria(report.criteria) > 0
  );
}

function checksBadgeText(report: ReportView, problems: boolean): string {
  if (problems) return 'Issues found';
  if (report.checks.pass === 0 && report.criteria.length === 0) return 'No checks recorded';
  return report.limitations.length > 0 ? 'Automated checks passed' : 'Checks passed';
}

function formatNextAction(nextAction: string): string {
  return nextAction.toLowerCase().replaceAll('_', ' ');
}

export function Folio({ folio, previewSrc, onOpenFile, onRevision, onPause, onResume, onAbort, notice }: FolioProps) {
  const [notes, setNotes] = useState('');
  const [checksOpenByArtifact, setChecksOpenByArtifact] = useState<{ id: string; open: boolean } | null>(null);
  const { work, artifact } = folio;
  const report = artifact?.report ?? null;
  const ready = artifact?.readiness === 'PREPARED_PRIVATE';
  const sortedCriteria = report ? sortCriteriaProblemsFirst(report.criteria) : [];
  const problemCriteriaCount = report ? countProblemCriteria(report.criteria) : 0;
  const problems = report ? hasCheckProblems(report) : false;
  const checksOpen =
    artifact && checksOpenByArtifact?.id === artifact.artifactId ? checksOpenByArtifact.open : problems;
  const pageSlots = artifact
    ? Array.from({ length: Math.max(artifact.previewPages, previewSrc.length) }, (_, index) => previewSrc[index])
    : [];

  return (
    <article className="folio" aria-label="Folio" data-testid="folio">
      <header className="folio-header">
        <div className="folio-heading">
          <h2>{assignmentName(work.title, folio.revision ? 'revise-' : 'prepare')}</h2>
          <p className="folio-work-reason">{dueLabel(work.due ?? null)}</p>
          {work.reason && !artifact ? (
            <p className="folio-work-reason" data-testid="work-reason">
              {work.state === 'STALE' ? 'A newer version of this assignment is available in Today.'
                : work.reason === 'NO_VERIFIED_PROVIDER' ? 'Saved privately. Waiting for a verified AI connection.' : formatNextAction(work.reason)}
            </p>
          ) : null}
        </div>
        <span className={`chip state-${work.state}`} data-testid="folio-state">
          {STATE_LABEL[work.state] ?? work.state}
        </span>
      </header>

      {notice ? (
        <p role="status" className="notice folio-banner folio-notice" data-testid="notice">
          {notice}
        </p>
      ) : null}

      {folio.revision ? (
        <p className="revision-note folio-banner folio-revision-note" data-testid="revision-note">
          Revision request: {folio.revision.notes}
        </p>
      ) : null}

      {folio.assignment && (
        <section className="source-brief" aria-label="Assignment instructions">
          <h3>{folio.assignment.course || 'Assignment'} · Instructions</h3>
          {folio.assignment.source && <p>{folio.assignment.source} · {folio.assignment.coverage}</p>}
          <p>{folio.assignment.instructions || 'No written instructions were supplied.'}</p>
          {folio.assignment.rubric && <><h3>Rubric</h3><p>{folio.assignment.rubric}</p></>}
        </section>
      )}
      {artifact ? (
        <div className="folio-workspace">
          <section aria-label="Preview" className="preview folio-preview">
            <div className="folio-section-head">
              <h3>Document preview</h3>
              {artifact.previewPages > 0 ? (
                <span className="folio-page-count" data-testid="preview-page-count">
                  {artifact.previewPages} {artifact.previewPages === 1 ? 'page' : 'pages'}
                </span>
              ) : null}
            </div>
            {artifact.previewPages === 0 ? (
              <p className="folio-preview-empty" data-testid="preview-unavailable">
                Preview unavailable for this version.
              </p>
            ) : (
              <ol className="pages folio-pages">
                {pageSlots.map((src, index) => (
                  <li key={index} className="folio-page-item">
                    {src ? (
                      <figure className="folio-page-figure">
                        <img
                          data-testid="preview-page"
                          alt={`Page ${index + 1} of the rendered document`}
                          src={src}
                        />
                        <figcaption className="folio-page-caption">
                          Page {index + 1} of {artifact.previewPages}
                        </figcaption>
                      </figure>
                    ) : (
                      <div className="folio-page-loading" role="status">
                        <span>Loading page {index + 1}…</span>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>

          <div className="folio-rail">
            <div className="folio-card folio-actions-card">
              <section aria-label="Artifact" className="artifact folio-summary">
                <p
                  className={`folio-readiness ${ready ? 'is-ready' : 'is-draft'}`}
                  data-testid="readiness"
                  data-readiness={artifact.readiness}
                >
                  {ready
                    ? 'Prepared privately. Review is optional; nothing has been submitted.'
                    : 'Draft, not ready. Unresolved items are listed below.'}
                </p>
                <div className="folio-primary-actions">
                  <button
                    type="button"
                    className="folio-btn-primary"
                    onClick={() => onOpenFile(artifact.artifactId)}
                  >
                    Open the editable file
                  </button>
                </div>
              </section>

              <section aria-label="Controls" className="controls folio-controls">
                <button type="button" onClick={onPause} disabled={['PAUSED', 'CANCELLED', 'STALE'].includes(work.state)}>
                  Pause
                </button>
                <button type="button" onClick={onResume} disabled={work.state !== 'PAUSED'}>
                  Resume
                </button>
                <button
                  type="button"
                  className="folio-btn-danger"
                  onClick={onAbort}
                  disabled={['CANCELLED', 'STALE', 'PREPARED_PRIVATE'].includes(work.state)}
                >
                  Abort
                </button>
              </section>
            </div>

            {report ? (
              <section aria-label="Checks" className="checks folio-checks">
                <div className="folio-section-head">
                  <h3>Checks and known gaps</h3>
                  <span
                    className={`folio-check-badge ${problems ? 'has-problems' : 'is-clean'}`}
                    data-testid="checks-status"
                  >
                    {checksBadgeText(report, problems)}
                  </span>
                </div>

                {report.unresolved.length > 0 ? (
                  <p className="folio-unresolved" data-testid="unresolved">
                    Unresolved: {report.unresolved.join(', ')}
                  </p>
                ) : null}

                <p className="folio-checks-summary" data-testid="checks-summary">
                  {problems
                    ? `${report.checks.fail} failed, ${report.checks.unknown} unknown, ${report.checks.pass} passed.`
                    : `${report.checks.pass} passed, ${report.checks.fail} failed, ${report.checks.unknown} unknown.`}
                </p>

                <details
                  className="folio-details folio-criteria-details"
                  data-testid="criteria-details"
                  open={checksOpen}
                  onToggle={(event) => {
                    setChecksOpenByArtifact({ id: artifact.artifactId, open: event.currentTarget.open });
                  }}
                >
                  <summary className="folio-summary-toggle">
                    {problemCriteriaCount > 0
                      ? `Check details (${problemCriteriaCount} to review of ${sortedCriteria.length})`
                      : `View all ${sortedCriteria.length} check details`}
                  </summary>
                  <ul className="folio-criteria" data-testid="criteria">
                    {sortedCriteria.map((criterion) => (
                      <li key={criterion.id} className="folio-criterion" data-status={criterion.status}>
                        <span className={`folio-criterion-status status-${criterion.status}`}>{criterion.status}</span>
                        <div className="folio-criterion-body">
                          <strong>{criterion.id}</strong>
                          {criterion.mandatory ? null : <span className="folio-advisory"> (advisory)</span>}
                          <span> — {criterion.reason}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </details>

                {report.limitations.length > 0 ? (
                  <div className="folio-limitations-block">
                    <h4 className="folio-subhead">Known gaps</h4>
                    <ul className="folio-limitations" data-testid="limitations">
                      {report.limitations.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <ul className="folio-limitations" data-testid="limitations" hidden />
                )}
              </section>
            ) : null}

            <form
              className="revision folio-revision"
              onSubmit={(event) => {
                event.preventDefault();
                if (notes.trim()) {
                  onRevision(notes.trim());
                  setNotes('');
                }
              }}
            >
              <label htmlFor="notes" className="folio-label">
                Request a revision (optional)
              </label>
              <textarea
                id="notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={3}
                placeholder="Describe what you want changed in the next version…"
              />
              <button type="submit" disabled={!notes.trim() || ['STALE', 'CANCELLED'].includes(work.state)}>
                Create revision order
              </button>
            </form>

            <details className="folio-details folio-technical" data-testid="technical-details">
              <summary className="folio-summary-toggle">Technical details</summary>
              <dl className="folio-meta">
                <dt>Version</dt>
                <dd>
                  <code data-testid="artifact-id">{artifact.artifactId}</code>
                </dd>
                <dt>SHA-256</dt>
                <dd>
                  <code data-testid="artifact-hash">{artifact.sha256}</code>
                </dd>
                {artifact.parentArtifactId ? (
                  <>
                    <dt>Previous version</dt>
                    <dd>
                      <code>{artifact.parentArtifactId}</code>
                    </dd>
                  </>
                ) : null}
                <dt>Work ID</dt>
                <dd>
                  <code>{work.workId}</code>
                </dd>
                <dt>Record version</dt>
                <dd>
                  <code>{work.recordVersion}</code>
                </dd>
              </dl>
            </details>
          </div>
        </div>
      ) : (
        <div className="folio-empty-layout">
          <div className="folio-card folio-actions-card folio-empty-card">
            <section aria-label="Artifact" className="folio-summary">
              <p data-testid="no-artifact">
                No artifact yet. {work.nextAction ? `Next: ${formatNextAction(work.nextAction)}.` : ''}
              </p>
            </section>
            <section aria-label="Controls" className="controls folio-controls">
              <button type="button" onClick={onPause} disabled={['PAUSED', 'CANCELLED', 'STALE'].includes(work.state)}>
                Pause
              </button>
              <button type="button" onClick={onResume} disabled={work.state !== 'PAUSED'}>
                Resume
              </button>
              <button
                type="button"
                className="folio-btn-danger"
                onClick={onAbort}
                disabled={['CANCELLED', 'STALE', 'PREPARED_PRIVATE'].includes(work.state)}
              >
                Abort
              </button>
            </section>
          </div>

          <details className="folio-details folio-technical" data-testid="technical-details">
            <summary className="folio-summary-toggle">Technical details</summary>
            <dl className="folio-meta">
              <dt>Work ID</dt>
              <dd>
                <code>{work.workId}</code>
              </dd>
              <dt>Record version</dt>
              <dd>
                <code>{work.recordVersion}</code>
              </dd>
            </dl>
          </details>
        </div>
      )}
    </article>
  );
}
