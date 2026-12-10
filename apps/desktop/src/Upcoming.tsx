import { STATE_LABEL, itemTitle, startOfDay } from './model.ts';
import type { TodayItem } from './model.ts';

// The next seven days by day, then work with no known date. Past-due work stays at the top.
export function Upcoming({ items, onOpen, compact = false }: { items: TodayItem[]; onOpen: (workId: string) => void; compact?: boolean }) {
  const today = startOfDay(new Date());
  const live = items.filter((item) => item.state !== 'CANCELLED' && !item.action.startsWith('revise'));
  const dated = live
    .map((item) => ({ item, date: item.assignment?.due ? startOfDay(new Date(`${item.assignment.due.slice(0, 10)}T12:00:00`)) : null }))
    .filter((entry) => entry.date && !Number.isNaN(entry.date.getTime()));
  const groups: { label: string; entries: TodayItem[] }[] = [];
  const overdue = dated.filter((entry) => entry.date! < today).map((entry) => entry.item);
  if (overdue.length) groups.push({ label: 'Past due', entries: overdue });
  for (let offset = 0; offset < 7; offset++) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    const entries = dated.filter((entry) => entry.date!.getTime() === day.getTime()).map((entry) => entry.item);
    if (entries.length || !compact)
      groups.push({
        label: offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : day.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }),
        entries,
      });
  }
  const undated = live.filter((item) => !item.assignment?.due);
  const Heading = compact ? 'h2' : 'h1';
  return (
    <section className={compact ? 'upcoming compact' : 'upcoming'} aria-label="Upcoming" data-testid="upcoming">
      <header className="page-head">
        <Heading>{compact ? 'Next 7 days' : 'Upcoming'}</Heading>
        {compact ? null : <p className="lead">Deadlines for the next seven days, and work with no known date.</p>}
      </header>
      {compact && groups.length === 0 ? <p className="muted">No deadlines in the next seven days.</p> : null}
      <ol className="days">
        {groups.map((group) => (
          <li key={group.label} className="day">
            <h3>{group.label}</h3>
            {group.entries.length === 0 ? (
              <p className="muted">Nothing due.</p>
            ) : (
              <ul>
                {group.entries.map((item) => (
                  <li key={item.workId}>
                    <button type="button" className="link-row" onClick={() => onOpen(item.workId)}>
                      <span>{itemTitle(item)}</span>
                      <span className="muted">{STATE_LABEL[item.state] ?? 'Working'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
        {!compact || undated.length ? (
          <li className="day">
            <h3>No date</h3>
            {undated.length === 0 ? (
              <p className="muted">Nothing without a date.</p>
            ) : (
              <ul>
                {undated.map((item) => (
                  <li key={item.workId}>
                    <button type="button" className="link-row" onClick={() => onOpen(item.workId)}>
                      <span>{itemTitle(item)}</span>
                      <span className="muted">{STATE_LABEL[item.state] ?? 'Working'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ) : null}
      </ol>
    </section>
  );
}
