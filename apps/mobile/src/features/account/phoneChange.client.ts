import { zRequestOtpResponse, zUserProfile } from '@buybuild/contracts/schemas';
import type { RequestOtpResponse, UserProfile } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/** Texts a code to the number the account is moving to. */
export function sendPhoneChangeCode(phone: string): Promise<RequestOtpResponse> {
  return apiRequest('/v1/auth/me/phone/code', parsedWith(zRequestOtpResponse), {
    method: 'POST',
    body: { phone },
    fallbackError: 'Could not send a code just now.',
  });
}

export function changePhone(phone: string, code: string): Promise<UserProfile> {
  return apiRequest('/v1/auth/me/phone', parsedWith(zUserProfile), {
    method: 'POST',
    body: { phone, code },
    fallbackError: 'Could not change your number just now.',
  });
}
