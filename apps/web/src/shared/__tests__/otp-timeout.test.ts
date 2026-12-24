import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { retryPhoneOtp, sendPhoneOtp, verifyPhoneOtpToken } from '../api/otp-auth.api';

/** The MSG91 widget can call neither `success` nor `failure`: the buttons must still come back. */
describe('a sign-in text service that never answers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.sendOtp = vi.fn();
    window.retryOtp = vi.fn();
    window.verifyOtp = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    delete window.sendOtp;
    delete window.retryOtp;
    delete window.verifyOtp;
  });

  it.each([
    ['sending', () => sendPhoneOtp('9845012345'), 'This is taking too long. Check your connection and try again.'],
    ['resending', () => retryPhoneOtp(), 'This is taking too long. Check your connection and try again.'],
    ['verifying', () => verifyPhoneOtpToken('123456'), 'This is taking too long. Check your connection and ask for a new code.'],
  ])('gives up on %s after 30 seconds', async (_name, call, message) => {
    const failed = expect(call()).rejects.toThrow(message);
    await vi.advanceTimersByTimeAsync(60_000);
    await failed;
  });

  it('leaves no timer behind once the widget answers', async () => {
    window.sendOtp = vi.fn((_identifier, success) => success?.({}));

    await sendPhoneOtp('9845012345');

    expect(vi.getTimerCount()).toBe(0);
  });
});
