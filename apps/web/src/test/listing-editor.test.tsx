import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { Listing, PublicListing } from '@buybuild/contracts/types';
import { ListingEditor } from '../shared/components/ListingEditor';
import { PublicListingDetail } from '../features/properties/components/PublicListingDetail';

/**
 * What a poster can do to their own listing, and what a buyer sees once they
 * have done it.
 */
vi.mock('../shared/api/listings.api', () => ({
  updateListing: vi.fn(),
  // The editor shows the listing's video section too.
  fetchListingVideo: vi.fn().mockResolvedValue(null),
  setListingAvailability: vi.fn(),
  renewListing: vi.fn(),
  // The editor and the review queue also load a listing's documents now.
  fetchMyListingDocuments: vi.fn().mockResolvedValue([]),
  fetchListingDocumentsForReview: vi.fn().mockResolvedValue([]),
  uploadListingDocument: vi.fn(),
  setListingVerification: vi.fn(),
  listingDocumentUrl: (id: string) => `/v1/listings/documents/${id}`,
}));

const LISTING: Listing = {
  id: 'uuid-1',
  listingCode: 'PROP-2026-000001',
  title: '3 BHK near Gokul Road',
  purpose: 'sale',
  propertyType: 'apartment',
  status: 'published',
  localityPublic: 'Gokul Road',
  city: 'Hubballi',
  state: 'Karnataka',
  pincode: '580030',
  salePricePaise: 7500000000,
  monthlyRentPaise: null,
  referralCode: null,
  reviewerFeedback: null,
  isVerified: false,
  createdAt: '2026-08-17T12:00:00.000Z',
};

const PUBLIC_LISTING: PublicListing = {
  id: 'uuid-1',
  listingCode: 'PROP-2026-000001',
  title: '3 BHK near Gokul Road',
  description: '',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Gokul Road',
  city: 'Hubballi',
  state: 'Karnataka',
  bedrooms: 3,
  bathrooms: 2,
  builtUpAreaSqft: 1450,
  salePricePaise: 7500000000,
  monthlyRentPaise: null,
  isVerified: true,
  isAvailable: true,
  coverImageUrl: null,
  publishedAt: '2026-08-17T12:00:00.000Z',
};

function renderEditor(listing: Listing = LISTING) {
  const onChanged = vi.fn();
  render(
    <MemoryRouter>
      <ListingEditor listing={listing} onChanged={onChanged} />
    </MemoryRouter>,
  );
  return { onChanged };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('a poster correcting their own listing', () => {
  it('sends only the fields they actually changed', async () => {
    const user = userEvent.setup();
    const { updateListing } = await import('../shared/api/listings.api');
    vi.mocked(updateListing).mockResolvedValue({ ...LISTING, title: 'Renamed' });

    const { onChanged } = renderEditor();
    await user.click(screen.getByRole('button', { name: 'Edit details' }));

    const title = screen.getByLabelText('Title');
    await user.clear(title);
    await user.type(title, 'Renamed');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(updateListing).toHaveBeenCalledWith('uuid-1', { title: 'Renamed' }));
    expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ title: 'Renamed' }));
  });

  it('adds furnishing items to a furnished home', async () => {
    const user = userEvent.setup();
    const { updateListing } = await import('../shared/api/listings.api');
    vi.mocked(updateListing).mockResolvedValue(LISTING);

    renderEditor({ ...LISTING, furnishing: 'semi_furnished', furnishingItems: { geyser: 1 } });
    await user.click(screen.getByRole('button', { name: 'Edit details' }));
    await user.click(screen.getByRole('button', { name: 'One more fan' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(updateListing).toHaveBeenCalledWith('uuid-1', { furnishingItems: { geyser: 1, fan: 1 } }),
    );
  });

  it('offers no furnishing items for an unfurnished home', async () => {
    const user = userEvent.setup();
    renderEditor({ ...LISTING, furnishing: 'unfurnished' });
    await user.click(screen.getByRole('button', { name: 'Edit details' }));

    expect(screen.queryByRole('group', { name: /What comes with it/ })).not.toBeInTheDocument();
  });

  it('sends the price as integer paise, not rupees', async () => {
    const user = userEvent.setup();
    const { updateListing } = await import('../shared/api/listings.api');
    vi.mocked(updateListing).mockResolvedValue(LISTING);

    renderEditor();
    await user.click(screen.getByRole('button', { name: 'Edit details' }));

    const price = screen.getByLabelText('Asking price (₹)');
    await user.clear(price);
    await user.type(price, '7200000');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(updateListing).toHaveBeenCalledWith('uuid-1', { salePricePaise: 720000000 }),
    );
  });

  it('asks the server for nothing when nothing changed', async () => {
    const user = userEvent.setup();
    const { updateListing } = await import('../shared/api/listings.api');

    renderEditor();
    await user.click(screen.getByRole('button', { name: 'Edit details' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(updateListing).not.toHaveBeenCalled();
  });

  it('says so when the server refuses the edit', async () => {
    const user = userEvent.setup();
    const { updateListing } = await import('../shared/api/listings.api');
    vi.mocked(updateListing).mockRejectedValue(new Error('Carpet area is larger than built-up'));

    renderEditor();
    await user.click(screen.getByRole('button', { name: 'Edit details' }));
    const title = screen.getByLabelText('Title');
    await user.clear(title);
    await user.type(title, 'Something else');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Carpet area is larger');
  });

  it('lets the owner of an under-construction sale add its RERA number', async () => {
    const user = userEvent.setup();
    const { updateListing } = await import('../shared/api/listings.api');
    vi.mocked(updateListing).mockResolvedValue({ ...LISTING, reraNumber: 'PRM/KA/RERA/1251' });

    renderEditor({ ...LISTING, possessionStatus: 'under_construction', reraNumber: null });
    await user.click(screen.getByRole('button', { name: 'Edit details' }));
    const field = screen.getByLabelText(/RERA registration number/);
    await user.type(field, ' PRM/KA/RERA/1251 ');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(updateListing).toHaveBeenCalledWith('uuid-1', { reraNumber: 'PRM/KA/RERA/1251' }));
  });

  it('does not send an unchanged RERA number, and hides the field on other listings', async () => {
    const user = userEvent.setup();
    const { updateListing } = await import('../shared/api/listings.api');
    vi.mocked(updateListing).mockResolvedValue(LISTING);

    renderEditor({ ...LISTING, possessionStatus: 'under_construction', reraNumber: 'PRM/1' });
    await user.click(screen.getByRole('button', { name: 'Edit details' }));
    // Once it has one, it can't be rubbed out here.
    expect(screen.getByLabelText(/RERA registration number/)).toBeRequired();
    const title = screen.getByLabelText('Title');
    await user.type(title, '!');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(updateListing).toHaveBeenCalledWith('uuid-1', { title: `${LISTING.title}!` }));
  });

  it('still saves a title fix on an older under-construction sale that has no number', async () => {
    const user = userEvent.setup();
    const { updateListing } = await import('../shared/api/listings.api');
    vi.mocked(updateListing).mockResolvedValue(LISTING);

    renderEditor({ ...LISTING, possessionStatus: 'under_construction', reraNumber: null });
    await user.click(screen.getByRole('button', { name: 'Edit details' }));
    expect(screen.getByLabelText(/RERA registration number/)).not.toBeRequired();
    await user.type(screen.getByLabelText('Title'), '!');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(updateListing).toHaveBeenCalledWith('uuid-1', { title: `${LISTING.title}!` }));
  });

  it.each([
    ['a ready sale', { possessionStatus: 'ready' as const }],
    ['a rental', { purpose: 'rent' as const, possessionStatus: 'under_construction' as const }],
  ])('has no RERA field on %s', async (_name, change) => {
    const user = userEvent.setup();
    renderEditor({ ...LISTING, ...change });
    await user.click(screen.getByRole('button', { name: 'Edit details' }));
    expect(screen.queryByLabelText(/RERA registration number/)).not.toBeInTheDocument();
  });
});

describe('marking a listing sold or rented', () => {
  it('offers "sold" for a sale and "rented" for a rental', () => {
    renderEditor();
    expect(screen.getByRole('button', { name: 'Mark as sold' })).toBeInTheDocument();

    render(
      <MemoryRouter>
        <ListingEditor
          listing={{ ...LISTING, purpose: 'rent', salePricePaise: null, monthlyRentPaise: 1500000 }}
          onChanged={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Mark as rented' })).toBeInTheDocument();
  });

  it('closes the listing and says where it went', async () => {
    const user = userEvent.setup();
    const { setListingAvailability } = await import('../shared/api/listings.api');
    vi.mocked(setListingAvailability).mockResolvedValue({ ...LISTING, status: 'unavailable' });

    const { onChanged } = renderEditor();
    await user.click(screen.getByRole('button', { name: 'Mark as sold' }));

    await waitFor(() =>
      expect(setListingAvailability).toHaveBeenCalledWith('uuid-1', { isAvailable: false }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('left search');
    expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ status: 'unavailable' }));
  });

  it('offers to put a closed listing back on the market', async () => {
    const user = userEvent.setup();
    const { setListingAvailability } = await import('../shared/api/listings.api');
    vi.mocked(setListingAvailability).mockResolvedValue(LISTING);

    renderEditor({ ...LISTING, status: 'unavailable' });
    await user.click(screen.getByRole('button', { name: 'Put back on the market' }));

    await waitFor(() =>
      expect(setListingAvailability).toHaveBeenCalledWith('uuid-1', { isAvailable: true }),
    );
  });
});

describe('renewing a listing from the agent page (no custom actions)', () => {
  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

  it('offers Renew on an expired listing, and renews it', async () => {
    const user = userEvent.setup();
    const { renewListing } = await import('../shared/api/listings.api');
    vi.mocked(renewListing).mockResolvedValue({ ...LISTING, expiresAt: inDays(60) });

    const { onChanged } = renderEditor({ ...LISTING, status: 'expired', expiresAt: null });
    expect(screen.queryByRole('button', { name: 'Mark as sold' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Renew' }));

    await waitFor(() => expect(renewListing).toHaveBeenCalledWith('uuid-1'));
    expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ status: 'published' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Live for another 60 days');
  });

  it('offers Keep it live in the last week, and nothing before it', () => {
    renderEditor({ ...LISTING, expiresAt: inDays(3) });
    expect(screen.getByRole('button', { name: 'Keep it live' })).toBeInTheDocument();

    render(
      <MemoryRouter>
        <ListingEditor listing={{ ...LISTING, expiresAt: inDays(30) }} onChanged={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole('button', { name: 'Keep it live' })).toHaveLength(1);
  });
});

describe('the page of a listing that has been sold', () => {
  it('says so, and offers no way to contact the seller', () => {
    render(
      <MemoryRouter>
        <PublicListingDetail listing={{ ...PUBLIC_LISTING, isAvailable: false }} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('status')).toHaveTextContent('This property has been sold');
    expect(screen.queryByRole('heading', { name: /^Contact the / })).not.toBeInTheDocument();
    // The page itself stays — the URL has been shared and indexed.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('3 BHK near Gokul Road');
  });

  it('still offers contact while the property is available', () => {
    render(
      <MemoryRouter>
        <PublicListingDetail listing={PUBLIC_LISTING} />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/has been sold/)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^Contact the / })).toBeInTheDocument();
  });
});
