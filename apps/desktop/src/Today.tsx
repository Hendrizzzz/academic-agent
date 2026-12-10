import { STATE_LABEL, dueText, itemTitle, needsYou, reasonText } from './model.ts';
import type { TodayItem } from './model.ts';
import { Upcoming } from './Upcoming.tsx';

function WorkCard({ item, onOpen }: { item: TodayItem; onOpen: (workId: string) => void }) {
  const title = itemTitle(item);
  const note = reasonText(item.state, item.reason);
  const due = dueText(item.assignment?.due ?? null);
  return (
    <li className="card work" data-testid="work-item" data-state={item.state}>
      <button type="button" className="card-button" onClick={() => onOpen(item.workId)} aria-label={`Open ${title}`}>
        <span className="card-main">
          <span className="card-title">{title}</span>
          <span className="card-meta">{[item.assignment?.course, due].filter(Boolean).join(' · ') || 'No due date'}</span>
          {note ? <span className="card-note">{note}</span> : null}
        </span>
        <span className={`chip state-${item.state}`} data-testid="state-chip">
          {STATE_LABEL[item.state] ?? 'Working'}
        </span>
      </button>
    </li>
  );
}

function Group({ title, items, onOpen, testId }: { title: string; items: TodayItem[]; onOpen: (workId: string) => void; testId: string }) {
  if (items.length === 0) return null;
  return (
    <section className="group" aria-label={title} data-testid={testId}>
      <h2>
        {title} <span className="count">{items.length}</span>
      </h2>
      <ul className="cards">
        {items.map((item) => (
          <WorkCard key={item.workId} item={item} onOpen={onOpen} />
        ))}
      </ul>
    </section>
  );
}

export function Today({ items, onOpen, onAdd }: { items: TodayItem[]; onOpen: (workId: string) => void; onAdd: () => void }) {
  const live = items.filter((item) => item.state !== 'CANCELLED');
  const attention = live.filter(needsYou);
  const ready = live.filter((item) => !needsYou(item) && ['PREPARED_PRIVATE', 'DRAFT_INCOMPLETE'].includes(item.state));
  const working = live.filter((item) => !attention.includes(item) && !ready.includes(item));
  return (
    <div className="today-layout">
      <div className="today-main">
        <header className="page-head">
          <h1>Today</h1>
          <p className="lead">{summary(attention.length, ready.length, working.length)}</p>
        </header>
        {live.length === 0 ? (
          <div className="empty" data-testid="today-empty">
            <h2>Nothing here yet</h2>
            <p>Add an assignment and your AI starts on it right away. You do not need to stay.</p>
            <button type="button" className="primary" onClick={onAdd}>
              Add assignment
            </button>
          </div>
        ) : null}
        <Group title="Needs you" items={attention} onOpen={onOpen} testId="needs-you" />
        <Group title="Ready to look at" items={ready} onOpen={onOpen} testId="ready" />
        <Group title="In progress" items={working} onOpen={onOpen} testId="in-progress" />
      </div>
      <aside className="today-side" aria-label="Upcoming deadlines">
        <Upcoming items={live} onOpen={onOpen} compact />
      </aside>
    </div>
  );
}

function summary(attention: number, ready: number, working: number): string {
  if (attention + ready + working === 0) return 'Your assignments will show up here.';
  const parts: string[] = [];
  if (attention) parts.push(`${attention} ${attention === 1 ? 'needs' : 'need'} you`);
  if (ready) parts.push(`${ready} ready to look at`);
  if (working) parts.push(`${working} in progress`);
  return parts.join(', ') + '.';
}
