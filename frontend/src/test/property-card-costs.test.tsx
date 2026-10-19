import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { PropertyCard } from '../features/properties/components/PropertyCard';
import { PublicListingDetail } from '../features/properties/components/PublicListingDetail';

/**
 * A sale and a rental answer different questions, and the card and page
 * answer each in its own terms.
 */
const BASE: PublicListing = {
  id: 'uuid-1',
  listingCode: 'PROP-2026-000001',
  title: '3 BHK near Vidyanagar',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  bedrooms: 3,
  builtUpAreaSqft: 1500,
  salePricePaise: 78_00_000_00,
  monthlyRentPaise: null,
  isVerified: false,
  isAvailable: true,
  publishedAt: '2026-10-01T00:00:00.000Z',
};

const RENTAL: PublicListing = {
  ...BASE,
  title: '2 BHK for rent',
  purpose: 'rent',
  bedrooms: 2,
  furnishing: 'semi_furnished',
  salePricePaise: null,
  monthlyRentPaise: 18_000_00,
  securityDepositPaise: 54_000_00,
  maintenancePaise: 1_500_00,
  availableFrom: '2099-11-05',
};

function renderCard(listing: PublicListing) {
  return render(
    <MemoryRouter>
      <PropertyCard listing={listing} />
    </MemoryRouter>,
  );
}

describe('a sale card', () => {
  it('shows the rate and an estimated EMI', () => {
    renderCard(BASE);

    // ₹78 L over 1,500 sq ft.
    expect(screen.getByText('₹5,200 / sq.ft')).toBeInTheDocument();
    // 75% of ₹78 L at 8.5% over 20 years — worked out separately.
    expect(screen.getByText('Est. EMI ₹50,768/mo')).toBeInTheDocument();
  });

  it('gives no home-loan EMI for a plot', () => {
    renderCard({ ...BASE, propertyType: 'plot' });

    expect(screen.queryByText(/Est\. EMI/)).not.toBeInTheDocument();
  });
});

describe('a rental card', () => {
  it('shows rent a month, the deposit and when it is free', () => {
    renderCard(RENTAL);

    expect(screen.getByText('/month')).toBeInTheDocument();
    expect(screen.getByText('Deposit ₹54,000')).toBeInTheDocument();
    expect(screen.getByText('Semi-furnished')).toBeInTheDocument();
    expect(screen.getByText('From 5 Nov')).toBeInTheDocument();
  });

  it('never shows rent per square foot, or a loan', () => {
    renderCard(RENTAL);

    expect(screen.queryByText(/sq\.ft/)).not.toBeInTheDocument();
    expect(screen.queryByText(/EMI/)).not.toBeInTheDocument();
  });

  it('claims no date the poster did not give', () => {
    renderCard({ ...RENTAL, availableFrom: null });

    expect(screen.queryByText('Now')).not.toBeInTheDocument();
    expect(screen.queryByText(/^From /)).not.toBeInTheDocument();
  });
});

describe('the listing page', () => {
  it('states every assumption behind the EMI, so it cannot pass for an offer', () => {
    render(
      <MemoryRouter>
        <PublicListingDetail listing={BASE} />
      </MemoryRouter>,
    );

    expect(screen.getByText('₹50,768/month')).toBeInTheDocument();
    const note = screen.getByText(/An estimate, not a loan offer/);
    expect(note).toHaveTextContent('75% of the price');
    expect(note).toHaveTextContent('8.5% a year over 20 years');
    expect(note).toHaveTextContent('Your lender’s rate decides the real figure.');
  });

  it('tells a tenant what it costs to move in', () => {
    render(
      <MemoryRouter>
        <PublicListingDetail listing={RENTAL} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Moving in' })).toBeInTheDocument();
    expect(screen.getByText('₹54,000')).toBeInTheDocument();
    expect(screen.getByText('₹1,500/month')).toBeInTheDocument();
    expect(screen.queryByText(/EMI/)).not.toBeInTheDocument();
  });
});
