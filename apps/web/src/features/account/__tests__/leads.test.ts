import { describe, expect, test } from 'vitest';
import type { ReceivedContactReveal } from '@buybuild/contracts/types';
import { leadsCsv, leadsSince } from '../leads';

const LEAD: ReceivedContactReveal = {
  id: '1',
  subjectType: 'listing',
  subjectCode: 'PROP-1',
  subjectName: '2 BHK, "corner" flat',
  buyerName: 'Ravi',
  buyerPhone: '+919845012345',
  revealedAt: '2026-11-08T10:00:00.000Z',
  status: 'visit_planned',
  note: 'Call after 6pm,\nnot before',
};

describe('leads as CSV', () => {
  test('one header and one row per lead, quoted where needed', () => {
    expect(leadsCsv([LEAD])).toBe(
      'Asked on,Name,Phone,Asked about,Code,Status,Note\r\n' +
        '2026-11-08,Ravi,9845012345,"2 BHK, ""corner"" flat",PROP-1,Visit planned,"Call after 6pm,\nnot before"\r\n',
    );
  });

  test('a name that a spreadsheet would run as a formula is kept as text', () => {
    const row = leadsCsv([{ ...LEAD, buyerName: '=HYPERLINK("http://x")', note: null }]).split('\r\n')[1];
    expect(row).toContain(`"'=HYPERLINK(""http://x"")"`);
  });
});

describe('leads in a date range', () => {
  const now = new Date('2026-11-09T12:00:00.000Z');
  const leads = [
    { revealedAt: '2026-11-08T00:00:00.000Z' },
    { revealedAt: '2026-10-25T00:00:00.000Z' },
    { revealedAt: '2026-09-01T00:00:00.000Z' },
  ];

  test('keeps the last 7 or 30 days', () => {
    expect(leadsSince(leads, '7', now)).toHaveLength(1);
    expect(leadsSince(leads, '30', now)).toHaveLength(2);
  });

  test('anything else in the URL keeps them all', () => {
    expect(leadsSince(leads, null, now)).toHaveLength(3);
    expect(leadsSince(leads, '9999', now)).toHaveLength(3);
  });
});
