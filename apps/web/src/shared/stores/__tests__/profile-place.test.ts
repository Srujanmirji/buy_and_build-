import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { SessionResponse } from '@buybuild/contracts/types';
import { lookupPincode } from '../../api/geo.api';
import { toUserProfile } from '../../hooks/use-phone-otp';
import { DEFAULT_PLACE, getStoredPlace, setStoredPlace, useSelectedPlace } from '../location.store';
import { clearSession, setSession, verifyStoredSession } from '../session.store';

vi.mock('../../api/geo.api', () => ({ lookupPincode: vi.fn() }));

const NOIDA = {
  pincode: '201301',
  district: 'Gautam Buddha Nagar',
  state: 'Uttar Pradesh',
  latitude: 28.57,
  longitude: 77.32,
  isDeliverable: true,
  localities: ['Noida'],
};
const PUNE = { ...DEFAULT_PLACE, pincode: '411001', district: 'Pune', state: 'Maharashtra' };
const USER = { id: 'u1', name: 'Asha', phone: '+919876543210', isOnboarded: true };

/** The pincode on an account is where to start, never over a place somebody chose. */
describe('the account’s own pincode', () => {
  beforeEach(() => {
    clearSession();
    localStorage.clear();
    vi.mocked(lookupPincode).mockReset().mockResolvedValue(NOIDA);
  });

  it('is the place after sign-in when nobody has chosen one', async () => {
    const { result } = renderHook(() => useSelectedPlace());
    expect(result.current.pincode).toBe('580020');

    const signedIn = {
      user: { id: 'u1', phone: USER.phone, role: 'buyer', isOnboarded: true, pincode: '201301' },
      onboardingRequired: false,
    } as SessionResponse;
    act(() => setSession(toUserProfile(signedIn), 'buyer'));

    await waitFor(() => expect(result.current.district).toBe('Gautam Buddha Nagar'));
  });

  it('is picked up by somebody already signed in', async () => {
    setSession(USER, 'buyer');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ id: 'u1', role: 'buyer', pincode: '201301' })));
    await verifyStoredSession();
    vi.unstubAllGlobals();

    await waitFor(() => expect(getStoredPlace().pincode).toBe('201301'));
  });

  it('does not move somebody who chose a place, before or while it was looked up', async () => {
    setStoredPlace(PUNE);
    setSession({ ...USER, pincode: '201301' }, 'buyer');
    expect(lookupPincode).not.toHaveBeenCalled();
    expect(getStoredPlace().pincode).toBe('411001');

    localStorage.clear();
    let answer: (place: typeof NOIDA) => void = () => {};
    vi.mocked(lookupPincode).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    setSession({ ...USER, pincode: '201301' }, 'buyer');
    setStoredPlace(PUNE);
    await act(async () => answer(NOIDA));
    expect(getStoredPlace().pincode).toBe('411001');
  });

  it('goes at sign-out, for the next person on the device, and a late answer does not bring it back', async () => {
    const { result } = renderHook(() => useSelectedPlace());
    act(() => setSession({ ...USER, pincode: '201301' }, 'buyer'));
    await waitFor(() => expect(result.current.pincode).toBe('201301'));
    act(() => clearSession());
    expect(result.current.pincode).toBe('580020');

    let answer: (place: typeof NOIDA) => void = () => {};
    vi.mocked(lookupPincode).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    setSession({ ...USER, pincode: '201301' }, 'buyer');
    clearSession();
    await act(async () => answer(NOIDA));
    expect(getStoredPlace().pincode).toBe('580020');
  });

  it('leaves the place alone when it cannot be looked up', async () => {
    vi.mocked(lookupPincode).mockRejectedValue(new Error('offline'));
    await act(async () => setSession({ ...USER, pincode: '201301' }, 'buyer'));
    expect(getStoredPlace().pincode).toBe('580020');
  });
});
