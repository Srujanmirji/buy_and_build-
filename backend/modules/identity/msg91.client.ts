import { UnauthorizedError, UpstreamServiceError } from '../../src/http/app-error.js';

const MSG91_VERIFY_URL = 'https://api.msg91.com/api/v5/widget/verifyAccessToken';
const MSG91_TIMEOUT_MS = 5_000;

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
