import { afterEach, describe, expect, it, vi } from 'vitest';
import { renewListing } from '../api/listings.api';
import { renewalDue } from '../lib/listing-status';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-12T10:00:00.000Z');
const inDays = (days: number) => new Date(NOW.getTime() + days * DAY).toISOString();

/** When an owner is asked whether a listing is still available, or told it expired. */
describe('renewalDue', () => {
  it('asks at exactly seven days left, and at three', () => {
    expect(renewalDue({ status: 'published', expiresAt: inDays(7) }, NOW)).toBe('due');
    expect(renewalDue({ status: 'published', expiresAt: inDays(3) }, NOW)).toBe('due');
  });

  it('does not ask a day earlier, or with a month to go', () => {
    expect(renewalDue({ status: 'published', expiresAt: inDays(8) }, NOW)).toBeNull();
    expect(renewalDue({ status: 'published', expiresAt: inDays(30) }, NOW)).toBeNull();
  });

  it('says an expired listing is expired, whatever its date', () => {
    expect(renewalDue({ status: 'expired', expiresAt: null }, NOW)).toBe('expired');
    expect(renewalDue({ status: 'expired' }, NOW)).toBe('expired');
  });

  it('asks nothing of a listing with no expiry: paused, sold, a draft', () => {
    expect(renewalDue({ status: 'published', expiresAt: null }, NOW)).toBeNull();
    expect(renewalDue({ status: 'published' }, NOW)).toBeNull();
    for (const status of ['paused', 'unavailable', 'draft', 'pending_review']) {
      expect(renewalDue({ status, expiresAt: inDays(3) } as never, NOW)).toBeNull();
    }
  });
});

describe('renewListing', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('POSTs to the listing’s renew route', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 409 }));
    vi.stubGlobal('fetch', fetch);

    await expect(renewListing('a b')).rejects.toThrow();

    expect(fetch).toHaveBeenCalledWith(
      '/v1/listings/a%20b/renew',
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
