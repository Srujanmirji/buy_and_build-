import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendPhoneOtp, verifyPhoneOtp } from '../api/otp-auth.api';

/** A request can hang without ever answering: the buttons must still come back. */
describe('a sign-in request that never answers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([
    ['sending', () => sendPhoneOtp('9845012345'), 'This is taking too long. Check your connection and try again.'],
    ['verifying', () => verifyPhoneOtp('9845012345', '123456', true), 'This is taking too long. Check your connection and ask for a new code.'],
  ])('gives up on %s after 30 seconds', async (_name, call, message) => {
    const failed = expect(call()).rejects.toThrow(message);
    await vi.advanceTimersByTimeAsync(30_000);
    await failed;
  });

  it('leaves no timer behind once the server answers', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ allowed: true, remaining: 2, retryAfterSeconds: 0 })),
    );

    await sendPhoneOtp('9845012345');

    expect(vi.getTimerCount()).toBe(0);
  });
});
