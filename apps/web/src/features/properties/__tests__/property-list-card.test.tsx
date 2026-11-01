import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { PropertyListCard } from '../components/PropertyListCard';

vi.mock('../../../shared/components/ShortlistButton', () => ({ ShortlistButton: () => null }));

const rental = {
  id: 'l1',
  listingCode: 'PROP-1',
  title: '2 BHK flat for rent in Vidyagiri',
  purpose: 'rent',
  propertyType: 'apartment',
  localityPublic: 'Vidyagiri',
  city: 'Dharwad',
  bedrooms: 2,
  bathrooms: 2,
  monthlyRentPaise: 1_500_000,
  listedBy: 'agent',
  isVerified: false,
} as PublicListing;

function renderCard(listing: PublicListing) {
  render(
    <MemoryRouter>
      <PropertyListCard listing={listing} />
    </MemoryRouter>,
  );
}

describe('a listing row', () => {
  it('shows a dash for facts the poster left out, and names who to contact', () => {
    renderCard(rental);

    expect(screen.getByText('2 BHK + 2 Bath')).toBeInTheDocument();
    expect(screen.getAllByLabelText('Not stated')).toHaveLength(5); // area, furnishing, facing, floor, parking
    expect(screen.getByRole('link', { name: 'Contact Agent' })).toHaveAttribute(
      'href',
      '/properties/PROP-1#listing-title',
    );
  });

  it('says verified only when the listing is', () => {
    renderCard(rental);
    expect(screen.queryByText('Verified')).not.toBeInTheDocument();
  });

  it('never carries a phone number', () => {
    renderCard({ ...rental, isVerified: true });
    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\d{5}\s?\d{5}/);
  });
});
