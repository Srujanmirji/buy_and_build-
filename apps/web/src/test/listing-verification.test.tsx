import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { ListingVerification } from '../features/admin/components/ListingVerification';
import { PublicListingDetail } from '../features/properties/components/PublicListingDetail';

/**
 * The verified badge: what a reviewer decides it on, and what a buyer is told
 * it means.
 */
vi.mock('../shared/api/listings.api', () => ({
  fetchListingDocumentsForReview: vi.fn(),
  setListingVerification: vi.fn(),
  listingDocumentUrl: (id: string) => `/v1/listings/documents/${id}`,
}));

const DEED = {
  id: 'doc-1',
  kind: 'ownership_proof' as const,
  fileName: 'sale-deed.pdf',
  uploadedAt: '2026-10-19T10:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
});

const openDocuments = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(await screen.findByRole('button', { name: 'Check documents' }));

describe('a reviewer deciding the badge', () => {
  it('asks for the documents only when the reviewer opens them, since each look is logged', async () => {
    const user = userEvent.setup();
    const { fetchListingDocumentsForReview } = await import('../shared/api/listings.api');
    vi.mocked(fetchListingDocumentsForReview).mockResolvedValue([DEED]);

    render(<ListingVerification listingId="uuid-1" isVerified={false} />);

    expect(fetchListingDocumentsForReview).not.toHaveBeenCalled();
    // Nothing has been looked at, so there is nothing to grant the badge on.
    expect(screen.getByRole('button', { name: 'Mark as verified' })).toBeDisabled();

    await openDocuments(user);
    expect(fetchListingDocumentsForReview).toHaveBeenCalledWith('uuid-1');
    expect(await screen.findByRole('link', { name: 'sale-deed.pdf' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark as verified' })).toBeEnabled();
  });

  it('can take a badge back without opening anything', () => {
    render(<ListingVerification listingId="uuid-1" isVerified />);

    expect(screen.getByRole('button', { name: 'Remove badge' })).toBeEnabled();
  });

  it('says the documents could not be shown, not that there are none, and can try again', async () => {
    const user = userEvent.setup();
    const { fetchListingDocumentsForReview } = await import('../shared/api/listings.api');
    vi.mocked(fetchListingDocumentsForReview)
      .mockRejectedValueOnce(new Error('This cannot be shown right now. Try again.'))
      .mockResolvedValue([DEED]);

    render(<ListingVerification listingId="uuid-1" isVerified={false} />);
    await openDocuments(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('cannot be shown right now');
    expect(screen.queryByText(/Nothing on file/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark as verified' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: 'sale-deed.pdf' })).toBeInTheDocument();
  });

  it('cannot grant it when nothing is on file, and says why', async () => {
    const user = userEvent.setup();
    const { fetchListingDocumentsForReview } = await import('../shared/api/listings.api');
    vi.mocked(fetchListingDocumentsForReview).mockResolvedValue([]);

    render(<ListingVerification listingId="uuid-1" isVerified={false} />);
    await openDocuments(user);

    expect(await screen.findByText(/Nothing on file/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark as verified' })).toBeDisabled();
  });

  it('opens the document, then grants the badge', async () => {
    const user = userEvent.setup();
    const { fetchListingDocumentsForReview, setListingVerification } = await import(
      '../shared/api/listings.api'
    );
    vi.mocked(fetchListingDocumentsForReview).mockResolvedValue([DEED]);
    vi.mocked(setListingVerification).mockResolvedValue({
      listingCode: 'PROP-2026-000001',
      isVerified: true,
    });

    render(<ListingVerification listingId="uuid-1" isVerified={false} />);
    await openDocuments(user);

    const link = await screen.findByRole('link', { name: 'sale-deed.pdf' });
    expect(link).toHaveAttribute('href', '/v1/listings/documents/doc-1');

    await user.click(screen.getByRole('button', { name: 'Mark as verified' }));

    await waitFor(() => expect(setListingVerification).toHaveBeenCalledWith('uuid-1', true, undefined));
    expect(await screen.findByRole('button', { name: 'Remove badge' })).toBeInTheDocument();
  });

  it('shows the server’s refusal rather than a badge it did not grant', async () => {
    const user = userEvent.setup();
    const { fetchListingDocumentsForReview, setListingVerification } = await import(
      '../shared/api/listings.api'
    );
    vi.mocked(fetchListingDocumentsForReview).mockResolvedValue([DEED]);
    vi.mocked(setListingVerification).mockRejectedValue(
      new Error('This listing has no ownership document, so there is nothing to verify.'),
    );

    render(<ListingVerification listingId="uuid-1" isVerified={false} />);
    await openDocuments(user);
    await screen.findByRole('link', { name: 'sale-deed.pdf' });
    await user.click(screen.getByRole('button', { name: 'Mark as verified' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('nothing to verify');
    expect(screen.getByText('Not verified')).toBeInTheDocument();
  });
});

describe('what a buyer is told the badge means', () => {
  const listing: PublicListing = {
    id: 'uuid-1',
    listingCode: 'PROP-2026-000001',
    title: '3 BHK near Gokul Road',
    purpose: 'sale',
    propertyType: 'apartment',
    localityPublic: 'Gokul Road',
    city: 'Hubballi',
    state: 'Karnataka',
    isVerified: true,
    isAvailable: true,
    publishedAt: '2026-08-17T12:00:00.000Z',
  };

  it('says what was checked, not just "Verified"', () => {
    render(
      <MemoryRouter>
        <PublicListingDetail listing={listing} />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Ownership checked/)).toHaveTextContent(
      'our team has seen a document showing who owns this property',
    );
  });

  it('claims nothing for a listing nobody has checked', () => {
    render(
      <MemoryRouter>
        <PublicListingDetail listing={{ ...listing, isVerified: false }} />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/Ownership checked/)).not.toBeInTheDocument();
    expect(screen.queryByText('Verified')).not.toBeInTheDocument();
  });
});
