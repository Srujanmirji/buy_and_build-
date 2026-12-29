import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sendPhoneOtp, verifyPhoneOtp } from '../../../shared/api/otp-auth.api';

const sessionResponse = {
  onboardingRequired: true,
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    phone: '+919845012345',
    role: 'buyer' as const,
    isOnboarded: false,
  },
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
    status,
  });

const problem = (status: number, code: string, detail: string) =>
  json({ type: 'about:blank', title: 'Refused', status, code, detail }, status);

describe('the sign-in code client', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks our server to text the code', async () => {
    fetchMock.mockResolvedValue(json({ allowed: true, remaining: 2, retryAfterSeconds: 0 }));

    await sendPhoneOtp('9845012345');

    expect(fetchMock).toHaveBeenCalledWith(
      '/v1/auth/otp/send',
      expect.objectContaining({ body: JSON.stringify({ phone: '9845012345' }), method: 'POST' }),
    );
  });

  it.each([
    [30, 'We cannot send a code just now. Try again in 1 minute.'],
    [90, 'We cannot send a code just now. Try again in 2 minutes.'],
    [68_000, 'We cannot send a code just now. Try again in 19 hours.'],
  ])('says how long to wait when no code may be sent for %i seconds', async (seconds, message) => {
    fetchMock.mockResolvedValue(json({ allowed: false, remaining: 0, retryAfterSeconds: seconds }));

    await expect(sendPhoneOtp('9845012345')).rejects.toThrow(message);
  });

  it('shows the server’s own words when it refuses', async () => {
    fetchMock.mockResolvedValue(
      problem(429, 'OTP_LOCKED', 'Too many sign-in attempts. Try again in 60 minutes.'),
    );

    await expect(verifyPhoneOtp('9845012345', '123456', true)).rejects.toThrow(
      'Too many sign-in attempts. Try again in 60 minutes.',
    );
  });

  it('words a request that never reached the server', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(sendPhoneOtp('9845012345')).rejects.toThrow(
      'Could not reach Buy N Build. Check your connection and try again.',
    );
  });

  it('exchanges the number and code for a session', async () => {
    fetchMock.mockResolvedValue(json(sessionResponse));

    const session = await verifyPhoneOtp('9845012345', '123456', false);

    expect(session).toEqual(sessionResponse);
    expect(fetchMock).toHaveBeenCalledWith(
      '/v1/auth/msg91/verify',
      expect.objectContaining({
        body: JSON.stringify({ phone: '9845012345', code: '123456', rememberMe: false }),
        credentials: 'include',
        method: 'POST',
      }),
    );
  });
});
