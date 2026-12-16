import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ListingModerationQueue } from '../components/ListingModerationQueue';

/**
 * These used to assert the payout maths itself. That now lives in the database
 * and is tested against it, so what matters here is different: the queue must
 * report honestly what the server did — including when it paid nobody — and
 * must never invent a payout of its own.
 */
vi.mock('../../../shared/api/listings.api', () => ({
  fetchModerationQueue: vi.fn(),
  moderateListing: vi.fn(),
  // The editor and the review queue also load a listing's documents now.
  fetchMyListingDocuments: vi.fn().mockResolvedValue([]),
  fetchListingDocumentsForReview: vi.fn().mockResolvedValue([]),
  uploadListingDocument: vi.fn(),
  setListingVerification: vi.fn(),
  listingDocumentUrl: (id: string) => `/v1/listings/documents/${id}`,
}));

const LISTING = {
  id: 'listing-1',
  listingCode: 'PROP-2026-000001',
  title: '3 BHK near Gokul Road',
  purpose: 'sale' as const,
  propertyType: 'apartment',
  status: 'published',
  localityPublic: 'Gokul Road',
  city: 'Hubballi',
  state: 'Karnataka',
  pincode: '580030',
  salePricePaise: 7500000000,
  monthlyRentPaise: null,
  referralCode: 'BNBASHA1',
  reviewerFeedback: null,
  isVerified: false,
  createdAt: '2026-08-17T12:00:00.000Z',
  description: '',
  photos: [],
  video: null,
  videoUrl: null,
  voiceOver: null,
  hasContactDetails: false,
  details: {
    id: 'listing-1',
    listingCode: 'PROP-2026-000001',
    title: '3 BHK near Gokul Road',
    purpose: 'sale' as const,
    propertyType: 'apartment' as const,
    localityPublic: 'Gokul Road',
    city: 'Hubballi',
    state: 'Karnataka',
    isAvailable: true,
    isVerified: false,
    publishedAt: null,
  },
};

async function renderQueue() {
  const { fetchModerationQueue } = await import('../../../shared/api/listings.api');
  vi.mocked(fetchModerationQueue).mockResolvedValue([LISTING]);
  render(<ListingModerationQueue />);
  return screen.findByText(/3 BHK near Gokul Road/i);
}

describe('Listing moderation and the referral payout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reports the credit when the server paid the referring agent', async () => {
    const user = userEvent.setup();
    const { moderateListing } = await import('../../../shared/api/listings.api');
    vi.mocked(moderateListing).mockResolvedValue({
      listing: { ...LISTING, status: 'published' },
      award: { paid: true, points: 400, agentCode: 'BNBASHA1' },
    });

    await renderQueue();
    await user.click(screen.getByRole('button', { name: /Keep & pay/i }));

    expect(await screen.findByText(/Reviewed and kept\. ₹400 credited to BNBASHA1/i)).toBeInTheDocument();
    expect(vi.mocked(moderateListing)).toHaveBeenCalledWith('listing-1', {
      decision: 'approve',
      reviewerFeedback: undefined,
    });
  });

  it('says plainly that nobody was paid, and leaves the listing up', async () => {
    const user = userEvent.setup();
    const { moderateListing } = await import('../../../shared/api/listings.api');
    vi.mocked(moderateListing).mockResolvedValue({
      listing: { ...LISTING, status: 'published' },
      award: { paid: false, points: null, agentCode: null, reason: 'self_referral' },
    });

    await renderQueue();
    await user.click(screen.getByRole('button', { name: /Keep & pay/i }));

    expect(await screen.findByText(/No referral payout — self referral/i)).toBeInTheDocument();
  });

  it('stays quiet about payouts when no code was quoted', async () => {
    const user = userEvent.setup();
    const { moderateListing } = await import('../../../shared/api/listings.api');
    vi.mocked(moderateListing).mockResolvedValue({
      listing: { ...LISTING, referralCode: null, status: 'published' },
      award: { paid: false, points: null, agentCode: null, reason: 'no_referral_code' },
    });

    await renderQueue();
    await user.click(screen.getByRole('button', { name: /Keep & pay/i }));

    expect(await screen.findByText(/^Reviewed and kept\.$/i)).toBeInTheDocument();
    expect(screen.queryByText(/credited to/i)).not.toBeInTheDocument();
  });

  it('never claims a payout the server did not make', async () => {
    // The failure this guards: telling an admin an agent was paid when the
    // request errored, so nobody checks and the agent is never credited.
    const user = userEvent.setup();
    const { moderateListing } = await import('../../../shared/api/listings.api');
    vi.mocked(moderateListing).mockRejectedValue(new Error('Your session has expired'));

    await renderQueue();
    await user.click(screen.getByRole('button', { name: /Keep & pay/i }));

    expect(await screen.findByText(/Your session has expired/i)).toBeInTheDocument();
    expect(screen.queryByText(/credited to/i)).not.toBeInTheDocument();
    // The listing stays in the queue, because it was not actually reviewed.
    expect(screen.getByText(/3 BHK near Gokul Road/i)).toBeInTheDocument();
  });

  it('will not reject without a reason for the poster', async () => {
    const user = userEvent.setup();
    const { moderateListing } = await import('../../../shared/api/listings.api');

    await renderQueue();
    await user.click(screen.getByRole('button', { name: /Take down/i }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/reason the poster will see/i), '   ');
    await user.click(within(dialog).getByRole('button', { name: /Take down/i }));

    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(vi.mocked(moderateListing)).not.toHaveBeenCalled();
  });

  it('sends the rejection reason through to the server', async () => {
    const user = userEvent.setup();
    const { moderateListing } = await import('../../../shared/api/listings.api');
    vi.mocked(moderateListing).mockResolvedValue({
      listing: { ...LISTING, status: 'rejected' },
      award: { paid: false, points: null, agentCode: null },
    });

    await renderQueue();
    await user.click(screen.getByRole('button', { name: /Take down/i }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText(/reason the poster will see/i),
      'Photos do not match the address',
    );
    await user.click(within(dialog).getByRole('button', { name: /Take down/i }));

    await waitFor(() =>
      expect(vi.mocked(moderateListing)).toHaveBeenCalledWith('listing-1', {
        decision: 'reject',
        reviewerFeedback: 'Photos do not match the address',
      }),
    );
  });
});
