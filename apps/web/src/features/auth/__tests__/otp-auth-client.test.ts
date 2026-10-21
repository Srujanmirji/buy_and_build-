import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sessionResponse = {
  onboardingRequired: true,
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    phone: '+919845012345',
    role: 'buyer' as const,
    isOnboarded: false,
  },
};

describe('MSG91 OTP client', () => {
  const sendOtp = vi.fn((_identifier: string, success?: (value: unknown) => void) =>
    success?.({ type: 'success' }),
  );
  const retryOtp = vi.fn((_channel: string | null, success?: (value: unknown) => void) =>
    success?.({ type: 'success' }),
  );
  const verifyOtp = vi.fn((_otp: string, success?: (value: unknown) => void) =>
    success?.({ type: 'success', message: 'verified-access-token' }),
  );

  beforeEach(() => {
    vi.resetModules();
    // The client refuses to start without these. They used to come from the
    // developer's own .env, so this passed on every laptop and failed in CI —
    // where there is no .env — on every merge to main since August.
    vi.stubEnv('VITE_MSG91_WIDGET_ID', 'test-widget');
    vi.stubEnv('VITE_MSG91_TOKEN_AUTH', 'test-token');
    vi.stubGlobal('fetch', vi.fn<typeof fetch>());
    Object.defineProperties(window, {
      retryOtp: { configurable: true, value: retryOtp },
      sendOtp: { configurable: true, value: sendOtp },
      verifyOtp: { configurable: true, value: verifyOtp },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    delete window.initSendOTP;
    delete window.retryOtp;
    delete window.sendOtp;
    delete window.verifyOtp;
    sendOtp.mockClear();
    retryOtp.mockClear();
    verifyOtp.mockClear();
  });

  it('sends an Indian mobile number in MSG91 international format', async () => {
    const { sendPhoneOtp } = await import('../../../shared/api/otp-auth.api');

    await sendPhoneOtp('9845012345');

    expect(sendOtp).toHaveBeenCalledWith(
      '919845012345',
      expect.any(Function),
      expect.any(Function),
    );
  });

  it('provides the callbacks required when initializing the MSG91 SDK', async () => {
    delete window.retryOtp;
    delete window.sendOtp;
    delete window.verifyOtp;
    const initSendOTP = vi.fn((_configuration: unknown) => {
      Object.defineProperties(window, {
        retryOtp: { configurable: true, value: retryOtp },
        sendOtp: { configurable: true, value: sendOtp },
        verifyOtp: { configurable: true, value: verifyOtp },
      });
    });
    Object.defineProperty(window, 'initSendOTP', { configurable: true, value: initSendOTP });
    const { sendPhoneOtp } = await import('../../../shared/api/otp-auth.api');

    await sendPhoneOtp('9845012345');

    expect(initSendOTP).toHaveBeenCalledWith(
      expect.objectContaining({
        failure: expect.any(Function),
        success: expect.any(Function),
      }),
    );
  });

  it('exchanges the verified widget token for a secure backend session', async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(sessionResponse), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }),
    );
    const { verifyPhoneOtp } = await import('../../../shared/api/otp-auth.api');

    const session = await verifyPhoneOtp('123456', false);

    expect(session).toEqual(sessionResponse);
    expect(fetchMock).toHaveBeenCalledWith('/v1/auth/msg91/verify', {
      body: JSON.stringify({ accessToken: 'verified-access-token', rememberMe: false }),
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    });
  });
});
