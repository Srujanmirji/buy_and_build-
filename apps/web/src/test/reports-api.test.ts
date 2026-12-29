import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  fetchReportedSubjects,
  reportLead,
  reportRequirement,
  reportResponse,
  resolveSubjectReports,
} from '../shared/api/reports.api';

/** The screens' tests stand in for these functions, so only this one sees the addresses and bodies. */
const ID = '9b2f1c4e-0000-4000-8000-000000000001';
const REPORT = { reason: 'abusive', note: 'Rude' } as const;

const KINDS = [
  { kind: 'requirement', send: reportRequirement, base: '/v1/listings/requirements' },
  { kind: 'response', send: reportResponse, base: '/v1/listings/requirement-responses' },
  { kind: 'lead', send: reportLead, base: '/v1/contact-reveals/received' },
] as const;

const answerWith = (body: unknown) =>
  vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => new Response(JSON.stringify(body), { status: 200 }));

afterEach(() => vi.restoreAllMocks());

describe.each(KINDS)('reports on a $kind', ({ kind, send, base }) => {
  test('are sent, listed and resolved on their own path', async () => {
    const sent = answerWith({ status: 'received' });
    await expect(send(ID, REPORT)).resolves.toEqual({ status: 'received' });
    expect(sent).toHaveBeenCalledExactlyOnceWith(
      `${base}/${ID}/reports`,
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: JSON.stringify(REPORT),
      }),
    );
    sent.mockRestore();

    const listed = answerWith([]);
    await expect(fetchReportedSubjects(kind)).resolves.toEqual([]);
    expect(listed).toHaveBeenCalledExactlyOnceWith(
      `${base}/admin/reports`,
      expect.objectContaining({ credentials: 'include' }),
    );
    listed.mockRestore();

    const resolved = answerWith({ reportsClosed: 1 });
    const decision = { subjectId: ID, decision: 'dismiss' } as const;
    await expect(resolveSubjectReports(kind, decision)).resolves.toEqual({ reportsClosed: 1 });
    expect(resolved).toHaveBeenCalledExactlyOnceWith(
      `${base}/admin/reports/resolve`,
      expect.objectContaining({ method: 'POST', body: JSON.stringify(decision) }),
    );
  });
});
