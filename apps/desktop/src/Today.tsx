import { STATE_LABEL } from './model.ts';
import type { ModelAccessView, TodayItem } from './model.ts';

export function ModelAccess({ access }: { access: ModelAccessView | undefined }) {
  if (!access) return null;
  const connected = access.connection !== 'UNCONNECTED';
  return (
    <section className="model-access" aria-label="Model access" data-testid="model-access">
      <h2>Model access</h2>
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
    </section>
  );
}

export function Today({ items, onOpen }: { items: TodayItem[]; onOpen: (workId: string) => void }) {
  if (items.length === 0)
    return (
      <p className="empty" data-testid="today-empty">
        Nothing is being prepared yet.
      </p>
    );
  return (
    <ul className="work-list" aria-label="Today">
      {items.map((item) => (
        <li key={item.workId} data-testid="work-item" data-state={item.state}>
          <button type="button" onClick={() => onOpen(item.workId)} aria-label={`Open ${item.requirementRevisionId} ${item.action}`}>
            <span className="title">
              {item.requirementRevisionId}
              {item.action !== 'prepare' ? <small> · {item.action}</small> : null}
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
