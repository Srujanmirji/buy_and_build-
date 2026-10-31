import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { PublicListingDetail } from '../components/PublicListingDetail';

/**
 * Everything the poster told us reaches the page: every photo, and the
 * details a buyer checks after price and size.
 */
const FLAT: PublicListing = {
  id: 'uuid-1',
  listingCode: 'PROP-2026-000001',
  title: '2 BHK in Unkal',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Unkal',
  city: 'Hubballi',
  state: 'Karnataka',
  bedrooms: 2,
  bathrooms: 2,
  builtUpAreaSqft: 1260,
  carpetAreaSqft: 980,
  propertyFloor: 2,
  totalFloors: 4,
  facing: 'south_east',
  amenities: ['power_backup', 'lift'],
  salePricePaise: 95_00_000_00,
  isPriceNegotiable: true,
  isVerified: false,
  isAvailable: true,
  publishedAt: '2026-10-01T00:00:00.000Z',
  photos: [
    { id: 'p1', url: '/photos/1.jpg', isCover: true },
    { id: 'p2', url: '/photos/2.jpg', isCover: false },
    { id: 'p3', url: '/photos/3.jpg', isCover: false },
  ],
};

function renderPage(listing: PublicListing) {
  return render(
    <MemoryRouter>
      <PublicListingDetail listing={listing} />
    </MemoryRouter>,
  );
}

describe('the listing gallery', () => {
  it('steps through every photo, wrapping at the ends', async () => {
    const user = userEvent.setup();
    renderPage(FLAT);

    expect(screen.getByRole('img', { name: '2 BHK in Unkal — photo 1 of 3' })).toHaveAttribute('src', '/photos/1.jpg');

    await user.click(screen.getByRole('button', { name: 'Next photo' }));
    expect(screen.getByRole('img', { name: '2 BHK in Unkal — photo 2 of 3' })).toHaveAttribute('src', '/photos/2.jpg');

    await user.click(screen.getByRole('button', { name: 'Previous photo' }));
    await user.click(screen.getByRole('button', { name: 'Previous photo' }));
    expect(screen.getByRole('img', { name: '2 BHK in Unkal — photo 3 of 3' })).toBeInTheDocument();
  });

  it('jumps to a photo from its thumbnail', async () => {
    const user = userEvent.setup();
    renderPage(FLAT);

    await user.click(screen.getByRole('button', { name: 'Show photo 2' }));

    expect(screen.getByRole('button', { name: 'Show photo 2' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('img', { name: '2 BHK in Unkal — photo 2 of 3' })).toBeInTheDocument();
  });

  it('offers no controls for a single photo', () => {
    renderPage({ ...FLAT, photos: [{ id: 'p1', url: '/photos/1.jpg', isCover: true }] });

    expect(screen.queryByRole('button', { name: 'Next photo' })).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: '2 BHK in Unkal' })).toBeInTheDocument();
  });
});

describe('the listing details', () => {
  it('shows the details the poster gave', () => {
    renderPage(FLAT);

    const details = within(screen.getByRole('region', { name: 'Property details' }));
    expect(details.getByText('Carpet area')).toBeInTheDocument();
    expect(details.getByText('2nd of 4')).toBeInTheDocument();
    expect(details.getByText('South east')).toBeInTheDocument();

    const amenities = within(screen.getByRole('region', { name: 'Amenities' }));
    expect(amenities.getByText('Power backup')).toBeInTheDocument();
    expect(amenities.getByText('Lift')).toBeInTheDocument();

    expect(screen.getByText('Negotiable')).toBeInTheDocument();
  });

  it('leaves out sections it has nothing for', () => {
    renderPage({ ...FLAT, carpetAreaSqft: null, propertyFloor: null, facing: null, amenities: [] });

    expect(screen.queryByRole('region', { name: 'Property details' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Amenities' })).not.toBeInTheDocument();
  });

  it('measures and prices a plot by its plot area, with no rooms', () => {
    renderPage({
      ...FLAT,
      propertyType: 'plot',
      bedrooms: null,
      bathrooms: null,
      builtUpAreaSqft: null,
      carpetAreaSqft: null,
      plotAreaSqft: 2000,
      salePricePaise: 1_00_00_000_00,
    });

    expect(screen.getByText('Plot area')).toBeInTheDocument();
    expect(screen.queryByText('Bedrooms')).not.toBeInTheDocument();
    // ₹1 Cr over 2,000 sq ft.
    expect(screen.getByText('₹5,000')).toBeInTheDocument();
  });
});

describe('similar properties', () => {
  const OTHER: PublicListing = { ...FLAT, id: 'uuid-2', listingCode: 'PROP-2026-000002', title: '3 BHK by the park' };

  it('shows each one as a card linking to its page', () => {
    render(
      <MemoryRouter>
        <PublicListingDetail listing={FLAT} similar={[OTHER]} />
      </MemoryRouter>,
    );

    const section = within(screen.getByRole('region', { name: 'Similar properties' }));
    expect(section.getByRole('link', { name: '3 BHK by the park' })).toHaveAttribute(
      'href',
      '/properties/PROP-2026-000002',
    );
  });

  it('leaves the section out when there is nothing alike', () => {
    renderPage(FLAT);

    expect(screen.queryByRole('region', { name: 'Similar properties' })).not.toBeInTheDocument();
  });

  it('offers what is still available when this one has sold', () => {
    render(
      <MemoryRouter>
        <PublicListingDetail listing={{ ...FLAT, isAvailable: false }} similar={[OTHER]} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('region', { name: 'Still available nearby' })).toBeInTheDocument();
  });
});
