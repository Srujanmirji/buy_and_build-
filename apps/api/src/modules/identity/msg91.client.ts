import { UnauthorizedError, UpstreamServiceError } from '../../platform/http/app-error.js';
import { timed } from '../../platform/observability/outbound.js';

const MSG91_VERIFY_URL = 'https://api.msg91.com/api/v5/widget/verifyAccessToken';

/**
 * Server-sent codes, which the website and the app sign in with.
 *
 * The server asks MSG91 to send the code and later asks it to check one, so the
 * client never holds anything that proves it verified, and the auth key stays
 * on the server.
 */
const MSG91_SEND_URL = 'https://control.msg91.com/api/v5/otp';
const MSG91_CHECK_URL = 'https://control.msg91.com/api/v5/otp/verify';
const MSG91_TIMEOUT_MS = 5_000;
/** Must match the "valid for N minutes" wording in the DLT-approved OTP template. */
const OTP_EXPIRY_MINUTES = 5;
/** MSG91 sends four digits unless told; the app's code box takes exactly six. */
const OTP_LENGTH = 6;
/**
 * "Invalid authkey": the one answer to a code check that MSG91 documents as our
 * account's fault. A wrong or expired code comes back without a code.
 * https://docs.msg91.com/otp/verify-otp
 */
const MSG91_INVALID_AUTH_KEY = '201';
/** Long enough to be a phone number or a sign-in code, spaced or not. */
const LONG_DIGIT_RUN = /\d(?:[\s-]?\d){5,}/g;
/** Long enough to be an auth key or a token. */
const LONG_TOKEN = /[A-Za-z0-9_-]{16,}/g;
const MAX_REASON_LENGTH = 300;

type Fetch = typeof fetch;

function normalizePhone(identifier: string): string | null {
  const digits = identifier.startsWith('+') ? identifier.slice(1) : identifier;

  return /^[1-9][0-9]{7,14}$/.test(digits) ? `+${digits}` : null;
}

export async function verifyMsg91AccessToken(
  accessToken: string,
  authKey: string,
  fetchRequest: Fetch = fetch,
): Promise<string> {
  let response: Response;

  try {
    response = await timed('msg91', () =>
      fetchRequest(MSG91_VERIFY_URL, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          authkey: authKey,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ 'access-token': accessToken }),
        signal: AbortSignal.timeout(MSG91_TIMEOUT_MS),
      }),
    );
  } catch (error) {
    throw new UpstreamServiceError(
      'OTP_PROVIDER_UNAVAILABLE',
      'OTP verification is temporarily unavailable',
      { cause: error },
    );
  }

  let body: unknown;

  try {
    body = await response.json();
  } catch (error) {
    throw new UpstreamServiceError(
      'OTP_PROVIDER_UNAVAILABLE',
      'OTP verification is temporarily unavailable',
      { cause: error },
    );
  }

  if (!response.ok) {
    if (response.status >= 400 && response.status < 500) {
      throw new UnauthorizedError(
        'OTP_VERIFICATION_INVALID',
        'OTP verification is invalid or expired',
      );
    }

    throw new UpstreamServiceError(
      'OTP_PROVIDER_UNAVAILABLE',
      'OTP verification is temporarily unavailable',
    );
  }

  if (!body || typeof body !== 'object') {
    throw new UpstreamServiceError(
      'OTP_PROVIDER_UNAVAILABLE',
      'OTP provider returned an unusable response',
    );
  }

  const { message, type } = body as Record<string, unknown>;

  if (type !== 'success') {
    throw new UnauthorizedError(
      'OTP_VERIFICATION_INVALID',
      'OTP verification is invalid or expired',
    );
  }

  const phone = typeof message === 'string' ? normalizePhone(message) : null;

  if (!phone) {
    throw new UpstreamServiceError(
      'OTP_PROVIDER_UNAVAILABLE',
      'OTP provider returned an unusable identifier',
    );
  }

  return phone;
}

/** MSG91 wants a bare country-code-prefixed number: +919845012345 -> 919845012345. */
function toMsg91Mobile(phone: string): string {
  return phone.replace(/^\+/, '');
}

interface Msg91Answer {
  status: number;
  body: Record<string, unknown>;
}

/**
 * What MSG91 said, for our log only: never a phone number, a sign-in code or a
 * key. Some refusals carry no `message`, so those log the whole answer.
 */
function msg91Reason({ status, body }: Msg91Answer): Error {
  const said = `code ${String(body.code ?? 'none')}: ${String(body.message ?? JSON.stringify(body))}`;
  const masked = said
    .replace(LONG_TOKEN, '[token removed]')
    .replace(LONG_DIGIT_RUN, '[digits removed]')
    .slice(0, MAX_REASON_LENGTH);
  return new Error(`MSG91 answered HTTP ${status}, ${masked}`);
}

async function callMsg91(
  method: 'GET' | 'POST',
  url: string,
  authKey: string,
  fetchRequest: Fetch,
): Promise<Msg91Answer> {
  let response: Response;

  try {
    response = await timed('msg91', () =>
      fetchRequest(url, {
        method,
        headers: { accept: 'application/json', authkey: authKey },
        signal: AbortSignal.timeout(MSG91_TIMEOUT_MS),
      }),
    );
  } catch (error) {
    throw new UpstreamServiceError('OTP_PROVIDER_UNAVAILABLE', 'Could not send a code just now', {
      cause: error,
    });
  }

  if (response.status >= 500) {
    throw new UpstreamServiceError('OTP_PROVIDER_UNAVAILABLE', 'Could not send a code just now', {
      cause: new Error(`MSG91 answered HTTP ${response.status}`),
    });
  }

  let body: unknown;

  try {
    body = await response.json();
  } catch (error) {
    throw new UpstreamServiceError('OTP_PROVIDER_UNAVAILABLE', 'Could not send a code just now', {
      cause: error,
    });
  }

  if (!body || typeof body !== 'object') {
    throw new UpstreamServiceError(
      'OTP_PROVIDER_UNAVAILABLE',
      'OTP provider returned an unusable response',
    );
  }

  return { status: response.status, body: body as Record<string, unknown> };
}

/**
 * Asks MSG91 to text a code to this number.
 *
 * The code itself never reaches this server — MSG91 generates it, sends it,
 * and checks it. Nothing here can log it by accident, which is the point.
 */
export async function sendMsg91Otp(
  phone: string,
  authKey: string,
  templateId: string,
  fetchRequest: Fetch = fetch,
): Promise<void> {
  const url = `${MSG91_SEND_URL}?template_id=${encodeURIComponent(templateId)}&otp_expiry=${OTP_EXPIRY_MINUTES}&otp_length=${OTP_LENGTH}&mobile=${encodeURIComponent(toMsg91Mobile(phone))}`;
  const answer = await callMsg91('POST', url, authKey, fetchRequest);

  if (answer.body.type !== 'success') {
    throw new UpstreamServiceError('OTP_PROVIDER_UNAVAILABLE', 'Could not send a code just now', {
      cause: msg91Reason(answer),
    });
  }
}

/**
 * Checks a code with MSG91, returning the number it belongs to.
 *
 * Returns the phone rather than a boolean so it plugs into the same seam as the
 * access token check: both produce a verified number, and everything downstream
 * — the lock check, the account lookup, the session — is identical.
 */
export async function verifyMsg91Otp(
  phone: string,
  code: string,
  authKey: string,
  fetchRequest: Fetch = fetch,
): Promise<string> {
  const url = `${MSG91_CHECK_URL}?otp=${encodeURIComponent(code)}&mobile=${encodeURIComponent(toMsg91Mobile(phone))}`;
  // GET: MSG91 documents no other method for this address.
  // https://docs.msg91.com/otp/verify-otp
  const answer = await callMsg91('GET', url, authKey, fetchRequest);

  if (answer.body.type !== 'success') {
    if (String(answer.body.code) === MSG91_INVALID_AUTH_KEY) {
      throw new UpstreamServiceError(
        'OTP_PROVIDER_UNAVAILABLE',
        'OTP verification is temporarily unavailable',
        { cause: msg91Reason(answer) },
      );
    }

    // Everything else reads as a wrong or expired code, the ordinary case, so
    // an answer we do not recognise still counts towards the lock on guesses.
    throw new UnauthorizedError('OTP_VERIFICATION_INVALID', 'That code is wrong or has expired.', {
      cause: msg91Reason(answer),
    });
  }

  const verified = normalizePhone(phone);
  if (!verified) {
    throw new UnauthorizedError('OTP_VERIFICATION_INVALID', 'That is not a valid phone number.');
  }

  return verified;
}
