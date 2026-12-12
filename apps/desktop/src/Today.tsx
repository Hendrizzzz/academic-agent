import { STATE_LABEL } from './model.ts';
import { agenda, assignmentName, dueLabel } from './agenda.ts';
import type { ModelAccessView, TodayItem } from './model.ts';

export function ModelAccess({ access }: { access: ModelAccessView | undefined }) {
  if (!access) return null;
  const connected = access.connection !== 'UNCONNECTED';
  return (
    <section className="model-access" aria-label="Model access" data-testid="model-access">
      <h2>AI drafting is unavailable</h2>
      <p>You can save assignments now and check provider sign-in in Settings. Drafting waits for verified access.</p>
      <details>
      <summary>Connection details</summary>
      <dl>
        <dt>Connection</dt>
        <dd data-testid="model-connection">{connected ? 'Credential stored, not verified' : 'Not connected'}</dd>
        <dt>Free route</dt>
        <dd>{access.freeRoute === 'NOT_VERIFIED' ? 'Not verified' : access.freeRoute}</dd>
        <dt>Billing</dt>
        <dd>{access.billing === 'UNKNOWN' ? 'Unknown' : access.billing}</dd>
        <dt>Data terms</dt>
        <dd>{access.dataTerms === 'UNKNOWN' ? 'Unknown' : access.dataTerms}</dd>
      </dl>
      <p>{access.detail}</p>
      </details>
    </section>
  );
}

export function Today({ items, onOpen }: { items: TodayItem[]; onOpen: (workId: string) => void }) {
  const upcoming = agenda(items.filter(item => !['CANCELLED', 'STALE'].includes(item.state)));
  const groups = [
    { name: 'Needs you', items: items.filter(item => ['FAILED', 'WAITING_MODEL', 'PAUSED', 'DRAFT_INCOMPLETE'].includes(item.state)) },
    { name: 'Ready', items: items.filter(item => item.state === 'PREPARED_PRIVATE') },
    { name: 'Previous versions', items: items.filter(item => item.state === 'STALE') },
  ];
  const listed = new Set(groups.flatMap(group => group.items));
  groups.push({ name: 'Other work', items: items.filter(item => !listed.has(item)) });
  return (
    <div className="day-layout">
      <section aria-label="Today">
        <h2>Today</h2>
        {items.length === 0 && <p className="empty" data-testid="today-empty">Use Add assignment to paste instructions or import a text file.</p>}
        {groups.filter(group => group.items.length).map(group => (
          <section key={group.name}>
            <h3>{group.name}</h3>
            <WorkList items={group.items} onOpen={onOpen} />
          </section>
        ))}
      </section>
      <aside aria-label="Upcoming">
        <h2>Upcoming</h2>
        <p>Next seven days and undated work</p>
        {upcoming.length === 0 && <p>No upcoming assignments.</p>}
        {upcoming.map(item => (
          <button type="button" key={item.workId} onClick={() => onOpen(item.workId)}>
            <strong>{assignmentName(item.title, item.action)}</strong>
            <span>{item.course ? item.course + ' · ' : ''}{dueLabel(item.due)}</span>
          </button>
        ))}
      </aside>
    </div>
  );
}

function WorkList({ items, onOpen }: { items: TodayItem[]; onOpen: (workId: string) => void }) {
  return (
    <ul className="work-list">
      {items.map((item) => (
        <li key={item.workId} data-testid="work-item" data-state={item.state}>
          <button type="button" onClick={() => onOpen(item.workId)}>
            <span className="title">
              {assignmentName(item.title, item.action)}
              <small>{item.course ? item.course + ' · ' : ''}{dueLabel(item.due)}</small>
            </span>
            <span className={`chip state-${item.state}`} data-testid="state-chip">
              {STATE_LABEL[item.state] ?? item.state}
            </span>
          </button>
          {item.nextAction && item.state !== 'PREPARED_PRIVATE' ? <p className="next">Next: {item.nextAction.toLowerCase().replaceAll('_', ' ')}</p> : null}
        </li>
      ))}
    </ul>
  );
}
