import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ContactRevealEntry, ContactRevealSummary } from '@buybuild/contracts/types';
import { revealedPage } from './revealedList.ts';

const entry = (over: Partial<ContactRevealEntry>): ContactRevealEntry => ({
  id: 'r1',
  subjectType: 'listing',
  subjectCode: 'PROP-2026-000001',
  subjectName: '4 BHK villa, Keshwapur',
  phone: '+919000000001',
  revealedAt: '2026-12-20T10:00:00.000Z',
  ...over,
});
const summary = (over: Partial<ContactRevealSummary>): ContactRevealSummary => ({
  monthlyQuota: 5,
  revealsRemaining: 4,
  items: [],
  ...over,
});

test('each number carries what it is and where its page is', () => {
  const { rows } = revealedPage(
    summary({
      items: [
        entry({}),
        entry({ id: 'r2', subjectType: 'provider', subjectCode: 'SVC-1', subjectName: 'Sample Electricals' }),
        entry({ id: 'r3', subjectType: 'project', subjectCode: 'PRJ-1', secondaryPhone: '+919000000002' }),
      ],
    }),
  );

  assert.deepEqual(
    rows.map((row) => [row.kind, row.page?.href ?? null]),
    [['Property', '/properties/PROP-2026-000001'], ['Business', '/services/SVC-1'], ['Project', '/properties/projects/PRJ-1']],
  );
  assert.deepEqual(rows[0]?.phones, ['+919000000001']);
  assert.deepEqual(rows[2]?.phones, ['+919000000001', '+919000000002']);
});

test('a taken-down home with no name is called by its code', () => {
  assert.equal(revealedPage(summary({ items: [entry({ subjectName: '' })] })).rows[0]?.title, 'PROP-2026-000001');
});

test('the allowance never reads below none or above the month', () => {
  assert.equal(revealedPage(summary({ revealsRemaining: -1 })).remaining, 0);
  assert.equal(revealedPage(summary({ revealsRemaining: 9 })).remaining, 5);
});
