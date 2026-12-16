import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { PublicListingDetail } from '../components/PublicListingDetail';
import { clearSession } from '../../../shared/stores/session.store';

vi.mock('../../../shared/api/google-maps.api', () => ({
  isMapPickerAvailable: () => false,
  loadGoogleMaps: () => new Promise(() => {}),
  staticMapUrl: () => '',
}));

/**
 * The detail page for each kind of property: what a buyer of that kind needs is
 * there, what belongs to another kind is not, and the poster's number stays
 * behind the reveal for all of them.
 */
const BASE: PublicListing = {
  id: 'uuid-1',
  listingCode: 'PROP-2026-000001',
  title: 'Listing under test',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Unkal',
  city: 'Hubballi',
  state: 'Karnataka',
  isVerified: false,
  isAvailable: true,
  publishedAt: '2026-10-01T00:00:00.000Z',
  listedBy: 'owner',
};

const HOME_SALE: PublicListing = {
  ...BASE,
  title: '2 BHK flat for sale in Unkal',
  bedrooms: 2,
  bathrooms: 2,
  builtUpAreaSqft: 1260,
  carpetAreaSqft: 980,
  propertyFloor: 2,
  totalFloors: 4,
  facing: 'south_east',
  salePricePaise: 95_00_000_00,
};

const HOME_RENT: PublicListing = {
  ...HOME_SALE,
  title: '2 BHK flat for rent in Unkal',
  purpose: 'rent',
  salePricePaise: null,
  monthlyRentPaise: 18_000_00,
  securityDepositPaise: 90_000_00,
  furnishing: 'semi_furnished',
};

const OFFICE: PublicListing = {
  ...BASE,
  title: 'Ready office on Gokul Road',
  propertyType: 'commercial_office',
  propertySubtype: 'ready_to_move',
  purpose: 'rent',
  monthlyRentPaise: 60_000_00,
  builtUpAreaSqft: 1800,
  carpetAreaSqft: 1500,
  listedBy: 'agent',
};

const PLOT: PublicListing = {
  ...BASE,
  title: 'East-facing plot near Keshwapur',
  propertyType: 'plot',
  plotAreaSqft: 2400,
  salePricePaise: 1_20_00_000_00,
  facing: 'east',
};

const PG: PublicListing = {
  ...BASE,
  title: 'Sunrise PG for women',
  propertyType: 'pg',
  purpose: 'rent',
  monthlyRentPaise: 7_500_00,
  pgName: 'Sunrise Living',
  pgFor: 'women',
  pgSuitableFor: ['students'],
  meals: ['breakfast', 'dinner'],
  gateClosesAt: '22:30',
  guestsAllowed: false,
};

function renderDetail(listing: PublicListing) {
  return render(
    <MemoryRouter>
      <PublicListingDetail listing={listing} />
    </MemoryRouter>,
  );
}

const information = () => within(screen.getByRole('region', { name: 'Property information' }));

beforeEach(() => clearSession());
afterEach(() => clearSession());

describe('the listing page, by kind of property', () => {
  it('a home for sale shows rooms, areas, floor and facing, and a sale price', () => {
    renderDetail(HOME_SALE);

    expect(screen.getByRole('heading', { level: 1, name: HOME_SALE.title })).toBeInTheDocument();
    const facts = information();
    expect(facts.getByText('Bedrooms')).toBeInTheDocument();
    expect(facts.getByText('Carpet area')).toBeInTheDocument();
    expect(facts.getByText('2nd of 4')).toBeInTheDocument();
    expect(facts.getByText('South east')).toBeInTheDocument();
    expect(facts.getByText('Sale')).toBeInTheDocument();
    expect(facts.queryByText('PG name')).not.toBeInTheDocument();
    expect(facts.queryByText('Plot area')).not.toBeInTheDocument();
  });

  it('a home to rent shows the deposit and furnishing, and no sale-only rate', () => {
    renderDetail(HOME_RENT);

    expect(screen.getAllByText(/Deposit/).length).toBeGreaterThan(0);
    expect(screen.getByRole('region', { name: 'Furnishing details' })).toBeInTheDocument();
    expect(information().getByText('Rent')).toBeInTheDocument();
    expect(information().queryByText('Sale')).not.toBeInTheDocument();
  });

  it('a commercial office is named as one, with its kind and areas, and credited to its agent', () => {
    renderDetail(OFFICE);

    const facts = information();
    expect(facts.getByText('Office space')).toBeInTheDocument();
    expect(facts.getByText('Kind')).toBeInTheDocument();
    expect(facts.getByText('Carpet area')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Contact the agent' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Agent overview/ })).toBeInTheDocument();
  });

  it('a plot shows its plot area and no rooms', () => {
    renderDetail(PLOT);

    const facts = information();
    expect(facts.getByText('Plot')).toBeInTheDocument();
    expect(facts.queryByText('Bedrooms')).not.toBeInTheDocument();
    expect(facts.queryByText('Bathrooms')).not.toBeInTheDocument();
    expect(facts.queryByText('Carpet area')).not.toBeInTheDocument();
    // The headline rate is by plot area: 1.2 Cr over 2,400 sq ft.
    expect(screen.getByText('₹5,000')).toBeInTheDocument();
  });

  it('a PG shows its name, who it is for, meals and house rules of the gate', () => {
    renderDetail(PG);

    const facts = information();
    expect(facts.getByText('PG name')).toBeInTheDocument();
    expect(facts.getByText('Sunrise Living')).toBeInTheDocument();
    expect(facts.getByText('PG for')).toBeInTheDocument();
    expect(facts.getByText('Meals')).toBeInTheDocument();
    expect(facts.getByText('Gate closes')).toBeInTheDocument();
    expect(facts.getByText('Overnight guests')).toBeInTheDocument();
    expect(facts.getByText('Not allowed')).toBeInTheDocument();
    expect(facts.queryByText('Plot area')).not.toBeInTheDocument();
  });
});

describe.each([
  ['home for sale', HOME_SALE],
  ['home to rent', HOME_RENT],
  ['office', OFFICE],
  ['plot', PLOT],
  ['PG', PG],
])('the contact on a %s, signed out', (_kind, listing) => {
  it('is locked: a way to reveal it, and no number or street address anywhere', () => {
    renderDetail(listing);

    const contact = within(screen.getByRole('region', { name: /^Contact the / }));
    expect(contact.getByRole('link', { name: 'Reveal contact number' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^\+?\d[\d\s-]{8,}$/ })).not.toBeInTheDocument();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(screen.getByText('Phone number shared only after you reveal contact')).toBeInTheDocument();
    expect(screen.getByText(/The full address is shared by the .* once you are in touch\./)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\d{5}\s?\d{5}/);
  });
});

describe('a closed listing', () => {
  it('says it is gone and offers no contact bar', () => {
    renderDetail({ ...HOME_SALE, isAvailable: false });

    expect(screen.getByRole('status')).toHaveTextContent('This property has been sold.');
    expect(screen.queryByRole('link', { name: /^Contact / })).not.toBeInTheDocument();
  });
});
