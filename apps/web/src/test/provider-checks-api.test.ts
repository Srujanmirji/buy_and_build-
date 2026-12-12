import { afterEach, describe, expect, test, vi } from 'vitest';
import { ApiError } from '../shared/api/problem';
import {
  checkFileHref,
  checksForReview,
  decideCheck,
  myChecks,
  sendCheck,
} from '../shared/api/provider-checks.api';

const ID = '9b2f1c4e-0000-4000-8000-0000000000e1';
const CHECK = {
  kind: 'identity',
  reference: 'ABCDE1234F',
  fileName: 'pan.pdf',
  status: 'pending',
  reviewerNote: null,
  uploadedAt: '2026-12-11T10:00:00.123Z',
  reviewedAt: null,
};
const SUMMARY = {
  kinds: ['identity', 'gstin', 'trade_licence'],
  checks: [CHECK],
  isVerified: false,
};

const answer = (status: number, body: unknown) => {
  const fetchMock = vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};
const sent = (fetchMock: ReturnType<typeof answer>) => {
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  return { url, init, headers: new Headers(init.headers) };
};

describe('the verification checks client', () => {
  afterEach(() => vi.unstubAllGlobals());

  test('the owner’s checks come from their own business, with the cookie', async () => {
    const fetchMock = answer(200, SUMMARY);
    expect(await myChecks(ID)).toEqual(SUMMARY);
    const { url, init } = sent(fetchMock);
    expect(url).toBe(`/v1/services/providers/${ID}/checks`);
    expect(init.credentials).toBe('include');
  });

  test('a file goes as the raw body, its number in a header and never in the address', async () => {
    const fetchMock = answer(200, CHECK);
    const file = new File(['%PDF-1.4'], 'my pan.pdf', { type: 'application/pdf' });

    expect(await sendCheck(ID, 'identity', file, 'ABCDE1234F')).toEqual(CHECK);

    const { url, init, headers } = sent(fetchMock);
    expect(url).toBe(`/v1/services/providers/${ID}/checks/identity`);
    expect(url).not.toContain('ABCDE1234F');
    expect(init.method).toBe('PUT');
    expect(init.body).toBe(file);
    expect(headers.get('content-type')).toBe('application/pdf');
    expect(headers.get('x-reference')).toBe('ABCDE1234F');
    // Headers carry Latin-1 only: a name in Kannada or Hindi would make fetch throw.
    expect(headers.get('x-file-name')).toBe('my%20pan.pdf');
  });

  test('a refused file comes back as the server’s own words', async () => {
    answer(400, {
      type: 'about:blank',
      title: 'Bad request',
      status: 400,
      code: 'INVALID_REFERENCE',
      detail: 'That number doesn’t look right.',
    });
    await expect(
      sendCheck(ID, 'identity', new File(['x'], 'a.pdf', { type: 'application/pdf' }), 'NOPE'),
    ).rejects.toEqual(new ApiError(400, 'That number doesn’t look right.', 'INVALID_REFERENCE'));
  });

  test('our team reads the same checks from the admin route', async () => {
    const fetchMock = answer(200, SUMMARY);
    expect(await checksForReview(ID)).toEqual(SUMMARY);
    expect(sent(fetchMock).url).toBe(`/v1/services/admin/providers/${ID}/checks`);
  });

  test('a decision names the upload it was made on', async () => {
    const fetchMock = answer(200, { ...CHECK, status: 'approved' });
    await decideCheck(ID, 'identity', { status: 'approved', uploadedAt: CHECK.uploadedAt });
    const { url, init, headers } = sent(fetchMock);
    expect(url).toBe(`/v1/services/admin/providers/${ID}/checks/identity`);
    expect(init.method).toBe('PUT');
    expect(headers.get('content-type')).toBe('application/json');
    expect(JSON.parse(String(init.body))).toEqual({
      status: 'approved',
      uploadedAt: CHECK.uploadedAt,
    });
  });

  test('a decision on a file replaced meanwhile fails with its status kept', async () => {
    answer(409, {
      type: 'about:blank',
      title: 'Conflict',
      status: 409,
      code: 'CHECK_CHANGED',
      detail: 'The owner sent a new file since you opened this one.',
    });
    await expect(
      decideCheck(ID, 'identity', { status: 'approved', uploadedAt: CHECK.uploadedAt }),
    ).rejects.toMatchObject({ status: 409 });
  });

  test('each side opens the file through its own route', () => {
    expect(checkFileHref(ID, 'gstin', 'owner')).toBe(
      `/v1/services/providers/${ID}/checks/gstin/file`,
    );
    expect(checkFileHref(ID, 'gstin', 'admin')).toBe(
      `/v1/services/admin/providers/${ID}/checks/gstin/file`,
    );
  });
});
