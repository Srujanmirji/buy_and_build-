import { problemError } from './problem';
import { cancelPendingSignOut } from '../stores/session.store';
import { zSessionResponse } from '@buybuild/contracts/schemas';
import type { SessionResponse, VerifyMsg91AccessTokenRequest } from '@buybuild/contracts/types';

const MSG91_SCRIPT_URL = 'https://verify.msg91.com/otp-provider.js';
const MSG91_CAPTCHA_ID = 'msg91-captcha';
const MSG91_READY_TIMEOUT_MS = 10_000;
/** Long enough to solve the picture check MSG91 can show before it sends a code. */
const MSG91_ANSWER_TIMEOUT_MS = 60_000;

type Msg91Callback = (value: unknown) => void;

interface Msg91Configuration {
  captchaRenderId: string;
  exposeMethods: true;
  failure: Msg91Callback;
  success: Msg91Callback;
  tokenAuth: string;
  widgetId: string;
}

declare global {
  interface Window {
    initSendOTP?: (configuration: Msg91Configuration) => void;
    retryOtp?: (
      channel: string | null,
      success?: Msg91Callback,
      failure?: Msg91Callback,
      requestId?: string,
    ) => void;
    sendOtp?: (identifier: string, success?: Msg91Callback, failure?: Msg91Callback) => void;
    verifyOtp?: (
      otp: string,
      success?: Msg91Callback,
      failure?: Msg91Callback,
      requestId?: string,
    ) => void;
  }
}

let readyPromise: Promise<void> | null = null;

function hasExposedMethods(): boolean {
  return Boolean(window.sendOtp && window.retryOtp && window.verifyOtp);
}

function toError(value: unknown): Error {
  if (value instanceof Error) return value;
  if (typeof value === 'object' && value !== null && 'message' in value) {
    const message = Reflect.get(value, 'message');
    if (typeof message === 'string' && message.trim()) return new Error(message);
  }
  return new Error('OTP service could not complete the request. Please try again.');
}

function waitForExposedMethods(resolve: () => void, reject: (error: Error) => void): void {
  const deadline = Date.now() + MSG91_READY_TIMEOUT_MS;

  const check = () => {
    if (hasExposedMethods()) {
      resolve();
      return;
    }
    if (Date.now() >= deadline) {
      reject(new Error('OTP service took too long to load. Please refresh and try again.'));
      return;
    }
    window.setTimeout(check, 50);
  };

  check();
}

function initializeMsg91(): Promise<void> {
  if (hasExposedMethods()) return Promise.resolve();
  if (readyPromise) return readyPromise;

  const widgetId = import.meta.env.VITE_MSG91_WIDGET_ID?.trim();
  const tokenAuth = import.meta.env.VITE_MSG91_TOKEN_AUTH?.trim();

  if (!widgetId || !tokenAuth) {
    return Promise.reject(
      new Error('OTP login is not configured yet. Please contact Buy N Build support.'),
    );
  }

  readyPromise = new Promise<void>((resolve, reject) => {
    const start = () => {
      try {
        if (!window.initSendOTP) {
          reject(new Error('OTP service failed to load. Please refresh and try again.'));
          return;
        }
        window.initSendOTP({
          captchaRenderId: MSG91_CAPTCHA_ID,
          exposeMethods: true,
          failure: () => undefined,
          success: () => undefined,
          tokenAuth,
          widgetId,
        });
        waitForExposedMethods(resolve, reject);
      } catch (error) {
        reject(toError(error));
      }
    };

    if (window.initSendOTP) {
      start();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(`script[src="${MSG91_SCRIPT_URL}"]`);
    const script = existing ?? document.createElement('script');
    script.addEventListener('load', start, { once: true });
    script.addEventListener(
      'error',
      () => {
        if (!existing) script.remove();
        reject(new Error('OTP service failed to load. Please check your connection.'));
      },
      { once: true },
    );

    if (!existing) {
      script.async = true;
      script.src = MSG91_SCRIPT_URL;
      document.head.append(script);
    }
  }).catch((error: unknown) => {
    readyPromise = null;
    throw toError(error);
  });

  return readyPromise;
}

/** The widget can call neither callback, so each call is given a limit of its own. */
function invokeMsg91(
  register: (success: Msg91Callback, failure: Msg91Callback) => void,
  timeoutMessage = 'This is taking too long. Check your connection and try again.',
) {
  let timer: number | undefined;
  return new Promise<unknown>((resolve, reject) => {
    timer = window.setTimeout(() => reject(new Error(timeoutMessage)), MSG91_ANSWER_TIMEOUT_MS);
    register(resolve, (error) => reject(toError(error)));
  }).finally(() => window.clearTimeout(timer));
}

function readAccessToken(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return null;
  const type = Reflect.get(value, 'type');
  if (type !== undefined && type !== 'success') return null;

  const token = Reflect.get(value, 'access-token') ?? Reflect.get(value, 'message');
  return typeof token === 'string' && token.trim() ? token : null;
}

async function exchangeAccessToken(
  accessToken: string,
  rememberMe: boolean,
): Promise<SessionResponse> {
  const body: VerifyMsg91AccessTokenRequest = { accessToken, rememberMe };
  // Its answer, arriving late, would clear the cookie this is about to set.
  cancelPendingSignOut();
  const response = await fetch('/v1/auth/msg91/verify', {
    body: JSON.stringify(body),
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw problemError(response, json, 'Could not create your session. Please try again.');
  }

  const session = zSessionResponse.safeParse(json);
  if (!session.success) {
    throw new Error('The server returned an invalid session. Please try again.');
  }
  return session.data;
}

export async function sendPhoneOtp(phone: string): Promise<void> {
  await initializeMsg91();
  const sendOtp = window.sendOtp;
  if (!sendOtp) throw new Error('OTP service is unavailable. Please refresh and try again.');
  await invokeMsg91((success, failure) => sendOtp(`91${phone}`, success, failure));
}

export async function retryPhoneOtp(): Promise<void> {
  await initializeMsg91();
  const retryOtp = window.retryOtp;
  if (!retryOtp) throw new Error('OTP service is unavailable. Please refresh and try again.');
  await invokeMsg91((success, failure) => retryOtp('11', success, failure));
}

/**
 * Checks the code with MSG91 and returns the access token that proves it,
 * without signing in. For confirming something while already signed in, such
 * as deleting the account; the server checks the token itself.
 */
export async function verifyPhoneOtpToken(otp: string): Promise<string> {
  await initializeMsg91();
  const verifyOtp = window.verifyOtp;
  if (!verifyOtp) throw new Error('OTP service is unavailable. Please refresh and try again.');

  const result = await invokeMsg91(
    (success, failure) => verifyOtp(otp, success, failure),
    'This is taking too long. Check your connection and ask for a new code.',
  );
  const accessToken = readAccessToken(result);
  if (!accessToken) throw new Error('OTP verification did not return a valid access token.');
  return accessToken;
}

export async function verifyPhoneOtp(otp: string, rememberMe: boolean): Promise<SessionResponse> {
  return exchangeAccessToken(await verifyPhoneOtpToken(otp), rememberMe);
}


/**
 * Asks the server whether a code may be sent to this number.
 *
 * Called before the widget sends anything. The count lives on the server
 * because MSG91 sends from the browser — a counter in this page would reset on
 * refresh, which is the first thing anyone trying to spam a number would do.
 *
 * Throws when the number is locked, so callers show the wait rather than a
 * generic failure.
 */
export async function checkOtpAllowance(phone: string): Promise<void> {
  let result: { allowed: boolean; retryAfterSeconds: number } | null = null;

  /**
   * Raced against a timer rather than relying on AbortSignal.
   *
   * This check sits directly in front of "send me a code", so a gate that
   * hangs would leave someone staring at a spinner on the most important
   * screen in the app. An abort signal is not enough on its own — it is not
   * honoured everywhere, and a fetch that never settles then never settles.
   * The race is the part that actually guarantees this returns.
   */
  const GATE_TIMEOUT_MS = 2_000;

  try {
    const response = await Promise.race([
      fetch('/v1/auth/otp/request', {
        body: JSON.stringify({ phone }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), GATE_TIMEOUT_MS)),
    ]);

    if (response?.ok) {
      result = (await response.json()) as { allowed: boolean; retryAfterSeconds: number };
    }
  } catch {
    // Offline, or the gate is down. Let the sign-in proceed: this is one of two
    // checks, and the one that actually withholds a session runs on verify. A
    // gate that blocks sign-in when it cannot be reached is worse than the
    // abuse it prevents.
  }

  if (result && !result.allowed) {
    const minutes = Math.max(1, Math.ceil(result.retryAfterSeconds / 60));
    throw new Error(
      `Too many code requests for this number. Try again in ${minutes} ${
        minutes === 1 ? 'minute' : 'minutes'
      }.`,
    );
  }
}
