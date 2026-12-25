import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RECENTLY_VIEWED, useBrowserList } from '../lib/browser-lists';
import { addToCart, getCart } from '../stores/cart.store';
import { clearSession, getSession, setSession, signOut, verifyStoredSession } from '../stores/session.store';
import type { BuyableSKU } from '../types/materials';

/**
 * localStorage outlives a session on a shared device and any script on the page
 * can read it, so it holds as little of a person as the UI needs, and nothing
 * of theirs once they sign out.
 */
describe('What the browser keeps about a person', () => {
  beforeEach(() => localStorage.clear());

  it('stores only id, name, phone and onboarding, not email, GSTIN or address', () => {
    const fullProfile = {
      id: 'u1',
      name: 'Asha',
      phone: '+919876543210',
      isOnboarded: true,
      email: 'asha@example.com',
      gstin: '29ABCDE1234F1Z5',
      city: 'Bengaluru',
      pincode: '560001',
    };

    setSession(fullProfile, 'buyer');

    const raw = localStorage.getItem('buybuild_session_v1') ?? '';
    expect(JSON.parse(raw)).toEqual({
      user: { id: 'u1', name: 'Asha', phone: '+919876543210', isOnboarded: true },
      role: 'buyer',
    });
    expect(raw).not.toMatch(/asha@example|29ABCDE|560001/);
  });

  it('rewrites a full profile left by an older build', async () => {
    localStorage.setItem(
      'buybuild_session_v1',
      JSON.stringify({
        user: {
          id: 'u1',
          name: 'Asha',
          phone: '+91',
          isOnboarded: true,
          email: 'asha@example.com',
        },
        role: 'buyer',
      }),
    );
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));

    await verifyStoredSession();

    expect(localStorage.getItem('buybuild_session_v1')).not.toMatch(/asha@example/);
    expect(getSession()?.user.name).toBe('Asha');
    vi.unstubAllGlobals();
  });

  it('sign-out leaves no key with the person in it', () => {
    setSession({ id: 'u1', name: 'Asha', phone: '+91', isOnboarded: true }, 'buyer');
    addToCart({ offerId: 'o1', minOrderQty: 1 } as BuyableSKU);
    localStorage.setItem('buybuild_saved_properties_v1', '["p1"]');
    localStorage.setItem('buybuild_owner_listing_draft_v1', '{}');
    localStorage.setItem('buybuild_owner_listing_unsent_v1', '1');
    localStorage.setItem('buybuild_agent_drafts_v1', '[]');
    localStorage.setItem('buybuild_session_refused_v1', 'u1');
    localStorage.setItem('bnb.properties.recent', '["PROP-2026-000001"]');
    localStorage.setItem('bnb.properties.compare', '["PROP-2026-000001"]');
    localStorage.setItem('bnb.properties.saved-searches', '[{"url":"/properties/search?city=Pune","label":"Pune"}]');
    localStorage.setItem('buybuild_location_v2', '{"city":"Bengaluru"}');

    clearSession();

    expect(getCart()).toEqual([]);
    const left = Object.keys(localStorage);
    expect(
      left.filter((key) => key !== 'buybuild_cart_v1' || localStorage.getItem(key) !== '[]'),
    ).toEqual(['buybuild_location_v2']);
  });

  it('an expired session keeps the forms in progress, each with its owner, and only those', async () => {
    setSession({ id: 'u1', name: 'Asha', phone: '+91', isOnboarded: true }, 'buyer');
    localStorage.setItem('buybuild_seller_application_draft_v1', '{"userId":"u1"}');
    localStorage.setItem('buybuild_owner_listing_draft_v1', '{}');
    localStorage.setItem('buybuild_saved_properties_v1', '["p1"]');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })));

    await verifyStoredSession();

    expect(getSession()).toBeNull();
    expect(localStorage.getItem('buybuild_seller_application_draft_v1')).toBe('{"userId":"u1"}');
    expect(localStorage.getItem('buybuild_owner_listing_draft_v1')).toBe('{}');
    // Neither names its owner inside, so who they are is kept beside them.
    expect(localStorage.getItem('buybuild_session_refused_v1')).toBe('u1');
    expect(localStorage.getItem('buybuild_saved_properties_v1')).toBeNull();
    vi.unstubAllGlobals();
  });

  it('signing out removes the seller application in progress', async () => {
    setSession({ id: 'u1', name: 'Asha', phone: '+91', isOnboarded: true }, 'buyer');
    localStorage.setItem('buybuild_seller_application_draft_v1', '{"userId":"u1"}');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));

    await signOut();

    expect(localStorage.getItem('buybuild_seller_application_draft_v1')).toBeNull();
    vi.unstubAllGlobals();
  });

  it('sign-out empties a recently viewed list already on screen', () => {
    localStorage.setItem(RECENTLY_VIEWED.key, '["PROP-2026-000001"]');
    const { result } = renderHook(() => useBrowserList<string>(RECENTLY_VIEWED.key));
    expect(result.current).toEqual(['PROP-2026-000001']);

    act(() => clearSession());

    expect(result.current).toEqual([]);
  });
});
