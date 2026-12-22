import { UnauthorizedError, UpstreamServiceError } from '../../platform/http/app-error.js';

const MSG91_VERIFY_URL = 'https://api.msg91.com/api/v5/widget/verifyAccessToken';

/**
 * The server-sent path, used by the mobile app.
 *
 * The browser widget cannot run in React Native, so the app cannot obtain an
 * access token the way the website does. Here the server asks MSG91 to send
 * the code and later asks it to check one — which also means the client never
 * holds anything that proves it verified, and the auth key stays where it has
 * always been.
 */
const MSG91_SEND_URL = 'https://control.msg91.com/api/v5/otp';
const MSG91_CHECK_URL = 'https://control.msg91.com/api/v5/otp/verify';
const MSG91_TIMEOUT_MS = 5_000;
/** Must match the "valid for N minutes" wording in the DLT-approved OTP template. */
const OTP_EXPIRY_MINUTES = 5;
/** MSG91 sends four digits unless told; the app's code box takes exactly six. */
const OTP_LENGTH = 6;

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
    response = await fetchRequest(MSG91_VERIFY_URL, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        authkey: authKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ 'access-token': accessToken }),
      signal: AbortSignal.timeout(MSG91_TIMEOUT_MS),
    });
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

async function callMsg91(
  url: string,
  authKey: string,
  fetchRequest: Fetch,
): Promise<Record<string, unknown>> {
  let response: Response;

  try {
    response = await fetchRequest(url, {
      method: 'POST',
      headers: { accept: 'application/json', authkey: authKey },
      signal: AbortSignal.timeout(MSG91_TIMEOUT_MS),
    });
  } catch (error) {
    throw new UpstreamServiceError('OTP_PROVIDER_UNAVAILABLE', 'Could not send a code just now', {
      cause: error,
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

  return body as Record<string, unknown>;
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
  const body = await callMsg91(url, authKey, fetchRequest);

  if (body.type !== 'success') {
    throw new UpstreamServiceError('OTP_PROVIDER_UNAVAILABLE', 'Could not send a code just now');
  }
}

/**
 * Checks a code with MSG91, returning the number it belongs to.
 *
 * Returns the phone rather than a boolean so it plugs into the same seam the
 * widget path uses: both produce a verified number, and everything downstream
 * — the lock check, the account lookup, the session — is identical.
 */
export async function verifyMsg91Otp(
  phone: string,
  code: string,
  authKey: string,
  fetchRequest: Fetch = fetch,
): Promise<string> {
  const url = `${MSG91_CHECK_URL}?otp=${encodeURIComponent(code)}&mobile=${encodeURIComponent(toMsg91Mobile(phone))}`;
  const body = await callMsg91(url, authKey, fetchRequest);

  // A wrong or expired code is a 4xx with type "error". It is the ordinary
  // case, not an outage, and must not read as one.
  if (body.type !== 'success') {
    throw new UnauthorizedError('OTP_VERIFICATION_INVALID', 'That code is wrong or has expired.');
  }

  const verified = normalizePhone(phone);
  if (!verified) {
    throw new UnauthorizedError('OTP_VERIFICATION_INVALID', 'That is not a valid phone number.');
  }

  return verified;
}
