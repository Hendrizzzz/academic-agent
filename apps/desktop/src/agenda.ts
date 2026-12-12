export function assignmentName(title: string | null | undefined, action: string) {
  return (title?.trim() || 'Untitled assignment') + (action.startsWith('revise-') ? ' · Revision' : '');
}

function deadline(due: string | null) {
  if (!due) return Infinity;
  // Calendar dates belong to the displayed day even west of UTC.
  const time = Date.parse(due.length === 10 ? due + 'T00:00:00' : due);
  return Number.isFinite(time) ? time : Infinity;
}

export function dueLabel(due: string | null) {
  const time = deadline(due);
  if (!Number.isFinite(time)) return 'No due date';
  const options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };
  if (due && due.length > 10) Object.assign(options, { hour: 'numeric', minute: '2-digit' });
  return 'Due ' + new Intl.DateTimeFormat(undefined, options).format(time);
}

export function agenda<T extends { due: string | null }>(items: readonly T[], now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
  return items.filter(({ due }) => {
    const time = deadline(due);
    return time === Infinity || (time >= start.getTime() && time < end.getTime());
  }).sort((a, b) => deadline(a.due) - deadline(b.due));
}
