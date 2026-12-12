import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agenda, assignmentName } from '../../apps/desktop/src/agenda.ts';

test('upcoming includes today through day seven and undated work, sorted by deadline', () => {
  const now = new Date(2026, 11, 28, 14);
  const rows = ['2027-01-04', null, '2026-12-28', '2027-01-03', '2026-12-27'].map(due => ({ due }));
  assert.deepEqual(agenda(rows, now).map(item => item.due), ['2026-12-28','2027-01-03',null]);
  assert.equal(rows[0].due, '2027-01-04');
});
test('unnamed work and revision requests never expose storage identifiers', () => {
  assert.equal(assignmentName(null, 'prepare'), 'Untitled assignment');
  assert.equal(assignmentName('Essay', 'revise-abc'), 'Essay · Revision');
});
