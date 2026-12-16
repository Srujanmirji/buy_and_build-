import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OwnedListing } from '@buybuild/contracts/types';
import { readPostAgainNotice, startPostAgain } from '../../../shared/lib/post-again';

vi.mock('../../../shared/api/listings.api', () => ({
  fetchOwnListing: vi.fn(),
  startListingDraft: vi.fn(),
  updateListing: vi.fn(),
  deleteListing: vi.fn(),
}));

const api = await import('../../../shared/api/listings.api');

const OLD = {
  status: 'rejected',
  relationship: 'owner',
  listing: {
    id: 'old-1',
    listingCode: 'PROP-1',
    title: '2 BHK in Vidyanagar',
    description: 'East facing flat with a park view.',
    purpose: 'rent',
    propertyType: 'apartment',
    localityPublic: 'Vidyanagar',
    city: 'Hubballi',
    state: 'Karnataka',
    monthlyRentPaise: 1_500_000,
    isAvailable: true,
    isVerified: false,
    publishedAt: null,
  },
  unitNoPrivate: 'B-204',
  exactAddressPrivate: '12 Temple Road',
} as unknown as OwnedListing;

describe('Post again', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.fetchOwnListing).mockResolvedValue(OLD);
    vi.mocked(api.startListingDraft).mockResolvedValue({ id: 'new-1' } as never);
    vi.mocked(api.updateListing).mockResolvedValue({ id: 'new-1' } as never);
  });

  it('starts a new draft from the old details and leaves the old listing alone', async () => {
    const draftId = await startPostAgain('old-1');

    expect(draftId).toBe('new-1');
    expect(api.startListingDraft).toHaveBeenCalledWith(
      expect.objectContaining({ purpose: 'rent', propertyType: 'apartment', city: 'Hubballi' }),
    );
    const [target, patch] = vi.mocked(api.updateListing).mock.calls[0]!;
    expect(target).toBe('new-1');
    expect(patch).toMatchObject({
      title: '2 BHK in Vidyanagar',
      description: 'East facing flat with a park view.',
      monthlyRentPaise: 1_500_000,
      unitNoPrivate: 'B-204',
    });
    expect(api.deleteListing).not.toHaveBeenCalled();
  });

  it('copies no photos: no media call exists on this path and the patch carries none', async () => {
    await startPostAgain('old-1');

    const [, patch] = vi.mocked(api.updateListing).mock.calls[0]!;
    expect(Object.keys(patch)).not.toEqual(expect.arrayContaining(['photos']));
    expect(JSON.stringify(patch)).not.toMatch(/photo|floor_plan/i);
  });

  it('removes the new draft again if its answers could not be saved', async () => {
    vi.mocked(api.updateListing).mockRejectedValue(new Error('Could not save.'));
    vi.mocked(api.deleteListing).mockResolvedValue();

    await expect(startPostAgain('old-1')).rejects.toThrow('Could not save.');
    expect(api.deleteListing).toHaveBeenCalledWith('new-1');
  });

  it('reads the notice the form is opened with, and nothing else', () => {
    expect(readPostAgainNotice({ postAgain: { listingCode: 'PROP-1', reason: 'Wrong photos.' } })).toEqual({
      listingCode: 'PROP-1',
      reason: 'Wrong photos.',
    });
    expect(readPostAgainNotice(null)).toBeNull();
    expect(readPostAgainNotice({ postAgain: { reason: 'x' } })).toBeNull();
  });
});
