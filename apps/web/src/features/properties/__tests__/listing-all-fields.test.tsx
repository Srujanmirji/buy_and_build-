import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { PropertyCard } from '../components/PropertyCard';
import { PropertyListCard } from '../components/PropertyListCard';
import { PublicListingDetail } from '../components/PublicListingDetail';
import { compareRows } from '../routes/ComparePage';
import { cardBadges } from '../listing-details';

vi.mock('../../../shared/api/google-maps.api', () => ({
  isMapPickerAvailable: () => false,
  loadGoogleMaps: () => new Promise(() => {}),
  staticMapUrl: () => '',
}));

const BASE: PublicListing = {
  id: 'uuid-1',
  listingCode: 'PROP-2026-000001',
  title: 'A listing',
  purpose: 'rent',
  propertyType: 'apartment',
  localityPublic: 'Unkal',
  city: 'Hubballi',
  state: 'Karnataka',
  isVerified: false,
  isAvailable: true,
  publishedAt: '2026-10-01T00:00:00.000Z',
};

/** Fields that are public in the API but not yet cleared by the client, plus a number that must never appear. */
const UNDECIDED: Partial<PublicListing> = {
  directions: 'Turn left at the old temple',
  towerName: 'Tower Zeta',
  brokerageBp: 150,
};

const page = (listing: PublicListing) =>
  render(
    <MemoryRouter>
      <PublicListingDetail listing={listing} />
    </MemoryRouter>,
  );

/** The value shown beside a label in any description list on the page. */
function valueOf(label: string): string | null {
  const term = screen.queryAllByText(label, { selector: 'dt' })[0];
  return term?.nextElementSibling?.textContent ?? null;
}

describe('a residential rental with every public field', () => {
  const rental: PublicListing = {
    ...BASE,
    ...UNDECIDED,
    bedrooms: 2,
    bathrooms: 2,
    propertyType: 'apartment',
    transactionType: 'resale',
    rentMode: 'lease',
    currentCondition: 'vacant',
    kitchenType: 'modular',
    flooring: ['vitrified_tiles', 'wooden'],
    bedroomSizes: [{ lengthFt: 12, breadthFt: 10 }],
    coveredParking: 1,
    openParking: 2,
    builtUpAreaSqft: 1100,
    carpetAreaSqft: 900,
    monthlyRentPaise: 25_000_00,
    maintenancePaise: 1_500_00,
    maintenancePeriod: 'quarterly',
    parkingCharges: 'separate',
    membershipChargePaise: 5_000_00,
    priceDisplay: 'negotiable',
    utilitiesIncluded: ['water'],
    rentOffers: ['zero_brokerage'],
    isDepositNegotiable: true,
    subLocality: 'Gokul Road',
    landmark: 'Near the lake',
    projectName: 'Lake View Heights',
    propertyAgeYears: 5,
    reraNumber: 'PRM/KA/RERA/1234',
    possessionStatus: 'ready',
    lockInMonths: 6,
    noticeMonths: 1,
    listedBy: 'owner',
  };

  it('shows each fact under the label the owner saw in the form', () => {
    page(rental);
    expect(valueOf('New or resale')).toBe('Resale');
    expect(valueOf('Rent type')).toBe('Lease');
    expect(valueOf('Kitchen')).toBe('Modular');
    expect(valueOf('Bedroom sizes')).toBe('12 × 10 ft');
    expect(valueOf('Parking spaces')).toBe('1 covered, 2 open');
    expect(valueOf('Built-up area')).toBe('1,100 sq.ft');
    expect(valueOf('Age')).toBe('5 years');
    expect(valueOf('RERA')).toBe('PRM/KA/RERA/1234');
    expect(valueOf('Price shown as')).toBe('Negotiable');
    expect(valueOf('Maintenance billed')).toBe('Quarterly');
    expect(valueOf('Parking charges')).toBe('Charged separately');
    expect(valueOf('Club membership charge')).toBe('₹5,000');
    expect(valueOf('Utilities included')).toBe('Water');
    expect(valueOf('Deposit negotiable')).toBe('Yes');
    expect(valueOf('Project')).toBe('Lake View Heights');
    expect(valueOf('Area')).toBe('Gokul Road');
    expect(valueOf('Landmark')).toBe('Near the lake');
  });

  it('keeps what the client has not cleared off the page', () => {
    page(rental);
    const text = document.body.textContent ?? '';
    expect(text).not.toContain('old temple');
    expect(text).not.toContain('Tower Zeta');
    expect(text).not.toContain('Directions');
    expect(text).not.toMatch(/brokerage\s*:?\s*1\.5/i);
  });
});

describe('a commercial sale', () => {
  const office: PublicListing = {
    ...BASE,
    purpose: 'sale',
    propertyType: 'commercial_office',
    salePricePaise: 2_00_00_000_00,
    buildingType: 'business_park',
    pantry: 'wet',
    seatsMin: 20,
    seatsMax: 30,
    cabins: 3,
    hasFireNoc: true,
    hasOccupancyCertificate: false,
    isPreLeased: true,
    leaseDurationYears: 9,
    currentLeaseRentPaise: 1_20_000_00,
    expectedRoiBp: 850,
    rentEscalationBp: 500,
    idealFor: ['IT company'],
    expectedRentalPaise: 1_10_000_00,
  };

  it('shows the commercial terms with units', () => {
    page(office);
    expect(valueOf('Building type')).toBe('Business park');
    expect(valueOf('Pantry')).toBe('Wet pantry');
    expect(valueOf('Seats')).toBe('20 to 30');
    expect(valueOf('Cabins')).toBe('3');
    expect(valueOf('Fire NOC')).toBe('Yes');
    expect(valueOf('Occupancy certificate')).toBe('No');
    expect(valueOf('Pre-leased')).toBe('Yes');
    expect(valueOf('Lease term')).toBe('9 years');
    expect(valueOf('Current rent')).toBe('₹1,20,000 a month');
    expect(valueOf('Expected return')).toBe('8.5%');
    expect(valueOf('Rent increase')).toBe('5% a year');
    expect(valueOf('Ideal for')).toBe('IT company');
    expect(screen.getByRole('heading', { name: 'Commercial details' })).toBeInTheDocument();
  });
});

describe('a plot measured in acres', () => {
  const plot: PublicListing = {
    ...BASE,
    purpose: 'sale',
    propertyType: 'plot',
    salePricePaise: 50_00_000_00,
    plotAreaSqft: 108_900,
    areaUnit: 'acre',
    plotLengthFt: 330,
    plotBreadthFt: 330,
    roadWidthFt: 40,
    floorsAllowed: 3,
    zoneType: 'residential',
    electricityConnection: 'board',
    sewage: 'underground',
    constructionTypes: ['shed'],
    isCornerProperty: true,
  };

  it('shows the area in the unit entered, and the plot facts', () => {
    page(plot);
    expect(screen.getAllByText('2.5 acre (1,08,900 sq.ft)').length).toBeGreaterThan(0);
    expect(valueOf('Plot size')).toBe('330 × 330 ft');
    expect(valueOf('Road width')).toBe('40 ft');
    expect(valueOf('Floors allowed')).toBe('3');
    expect(valueOf('Zone')).toBe('Residential');
    expect(valueOf('Electricity')).toBe('Electricity board');
    expect(valueOf('Corner plot')).toBe('Yes');
    // A plot has no commercial or PG section.
    expect(screen.queryByRole('heading', { name: 'Commercial details' })).toBeNull();
  });

  it('puts the unit on the cards too', () => {
    render(
      <MemoryRouter>
        <PropertyCard listing={plot} />
      </MemoryRouter>,
    );
    expect(screen.getByText('2.5 acre')).toBeInTheDocument();
  });
});

describe('a PG and a flatmate room', () => {
  it('shows the PG facts', () => {
    page({
      ...BASE,
      propertyType: 'pg',
      monthlyRentPaise: 8_000_00,
      pgManagedBy: 'caretaker',
      pgTotalBeds: 24,
      foodCharges: 'fixed_monthly',
      foodChargePaise: 3_000_00,
      pgRentIncludes: ['wifi'],
      moveInChargePaise: 1_000_00,
    });
    expect(valueOf('Managed by')).toBe('A caretaker');
    expect(valueOf('Total beds')).toBe('24');
    expect(valueOf('Food charges')).toBe('Fixed a month, ₹3,000');
    expect(valueOf('Rent includes')).toBe('Wi-Fi');
    expect(valueOf('Move-in charge')).toBe('₹1,000');
  });

  it('shows the flatmate room', () => {
    page({ ...BASE, occupancy: 'flatmates', flatmateRoomType: 'private_room', flatmateRoomFeatures: ['ac'] });
    expect(valueOf('Sharing')).toBe('Looking for a flatmate');
    expect(valueOf('Room type')).toBe('Private room');
    expect(valueOf('Room has')).toBe('AC');
  });
});

describe('a sparse listing', () => {
  it('shows no empty row and never the words null or undefined', () => {
    const { container } = page({ ...BASE, monthlyRentPaise: 12_000_00 });
    const text = container.textContent ?? '';
    expect(text).not.toMatch(/\bnull\b|\bundefined\b|NaN/);
    for (const term of container.querySelectorAll('dt')) {
      expect(term.textContent?.trim()).not.toBe('');
      expect(term.nextElementSibling?.textContent?.trim()).toBeTruthy();
    }
    expect(screen.queryByRole('heading', { name: 'Commercial details' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Plot details' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'PG details' })).toBeNull();
  });
});

describe('result cards and the compare table', () => {
  const resale: PublicListing = {
    ...BASE,
    purpose: 'sale',
    salePricePaise: 80_00_000_00,
    bedrooms: 3,
    builtUpAreaSqft: 1500,
    transactionType: 'resale',
    possessionStatus: 'ready',
    propertyAgeYears: 4,
    reraNumber: 'PRM/KA/RERA/1',
  };

  it('badge the facts a buyer scans for on both card layouts', () => {
    for (const card of [<PropertyCard key="g" listing={resale} />, <PropertyListCard key="l" listing={resale} />]) {
      const { unmount } = render(<MemoryRouter>{card}</MemoryRouter>);
      const tags = screen.getByRole('list', { name: 'Key facts' });
      expect(tags.textContent).toContain('Resale');
      expect(tags.textContent).toContain('Ready to move');
      expect(tags.textContent).toContain('4 years old');
      expect(tags.textContent).toContain('RERA');
      unmount();
    }
  });

  it('show no badge list when nothing is stated', () => {
    render(
      <MemoryRouter>
        <PropertyCard listing={BASE} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('list', { name: 'Key facts' })).toBeNull();
  });

  it('put the new facts in the compare table', () => {
    const rows = compareRows([resale, { ...resale, listingCode: 'PROP-2' }]);
    expect(rows.find((row) => row.label === 'New or resale')?.values).toEqual(['Resale', 'Resale']);
    expect(rows.find((row) => row.label === 'Possession')?.values[0]).toBe('Ready to move');
  });
});

const SALE_HOME: PublicListing = {
  ...BASE,
  purpose: 'sale',
  propertyType: 'apartment',
  bedrooms: 3,
  bathrooms: 2,
  balconies: 2,
  salePricePaise: 90_00_000_00,
  bookingAmountPaise: 5_00_000_00,
  annualDuesPaise: 24_000_00,
  isPriceNegotiable: true,
  isAllInclusivePrice: true,
  isTaxExcluded: true,
  priceIncludes: ['car_parking'],
  superBuiltUpAreaSqft: 1800,
  builtUpAreaSqft: 1500,
  carpetAreaSqft: 1200,
  facing: 'east',
  propertyFloor: 3,
  totalFloors: 8,
  ownershipType: 'freehold',
  waterSupply: 'borewell',
  possessionStatus: 'ready',
  transactionType: 'resale',
  propertyAgeYears: 3,
  reraNumber: 'PRM/KA/RERA/9',
  reraApproved: true,
  videoUrl: 'https://www.youtube.com/watch?v=abc',
  amenities: ['lift'],
};

const OFFICE_RENT: PublicListing = {
  ...BASE,
  propertyType: 'commercial_shop',
  monthlyRentPaise: 60_000_00,
  securityDepositPaise: 3_00_000_00,
  lockInMonths: 12,
  noticeMonths: 3,
  isMainRoadFacing: true,
  hasFireNoc: true,
  hasOccupancyCertificate: true,
  rentEscalationBp: 500,
};

const FLATMATE_ROOM: PublicListing = {
  ...BASE,
  monthlyRentPaise: 9_000_00,
  occupancy: 'flatmates',
  flatmateRoomType: 'shared_room',
  flatmateRoomFeatures: ['attached_bathroom'],
  preferredTenants: ['family'],
  petsAllowed: false,
  nonVegAllowed: true,
};

describe('every kind of listing', () => {
  const kinds: Array<[string, PublicListing]> = [
    ['a sale home', SALE_HOME],
    ['a commercial rental', OFFICE_RENT],
    ['a flatmate room', FLATMATE_ROOM],
  ];

  it.each(kinds)('%s: shows no empty or null row', (_name, listing) => {
    const { container } = page(listing);
    expect(container.textContent).not.toMatch(/\bnull\b|\bundefined\b|NaN/);
    const terms = container.querySelectorAll('dt');
    expect(terms.length).toBeGreaterThan(5);
    for (const term of terms) {
      expect(term.textContent?.trim()).toBeTruthy();
      expect(term.nextElementSibling?.textContent?.trim()).toBeTruthy();
    }
  });

  it('a sale home shows its price extras, areas and RERA', () => {
    page(SALE_HOME);
    expect(valueOf('Booking amount')).toBe('₹5,00,000');
    expect(valueOf('Annual dues')).toBe('₹24,000');
    expect(valueOf('Super built-up area')).toBe('1,800 sq.ft');
    expect(valueOf('Carpet area')).toBe('1,200 sq.ft');
    expect(valueOf('Facing')).toBe('East');
    expect(valueOf('Balconies')).toBe('2');
    expect(valueOf('RERA')).toBe('PRM/KA/RERA/9');
    expect(valueOf('Price includes')).toBeTruthy();
    expect(valueOf('Ownership')).toBeTruthy();
    expect(valueOf('Water supply')).toBe('Borewell');
    expect(screen.getByRole('link', { name: /Video walkthrough/ })).toHaveAttribute('href', SALE_HOME.videoUrl);
  });

  it('a commercial rental shows its rent terms', () => {
    page(OFFICE_RENT);
    expect(valueOf('Lock-in')).toBe('12 months');
    expect(valueOf('Notice period')).toBe('3 months');
    expect(valueOf('On a main road')).toBe('Yes');
    expect(valueOf('Fire NOC')).toBe('Yes');
    expect(valueOf('Rent increase')).toBe('5% a year');
  });

  it('a flatmate room shows the room and the household rules', () => {
    page(FLATMATE_ROOM);
    expect(valueOf('Room type')).toBe('Shared room');
    expect(valueOf('Room has')).toBeTruthy();
    expect(screen.getByText('No pets')).toBeInTheDocument();
    expect(screen.getByText('Non-veg allowed')).toBeInTheDocument();
  });

  it('a plot with a stale age or possession answer shows neither on its card', () => {
    const stale: PublicListing = { ...BASE, propertyType: 'plot', plotAreaSqft: 2400, propertyAgeYears: 9, possessionStatus: 'ready' };
    expect(cardBadges(stale).join(' ')).not.toMatch(/old/);
    expect(cardBadges({ ...stale, propertyType: 'pg' })).toEqual([]);
    expect(cardBadges({ ...stale, propertyType: 'apartment' })).toEqual(['Ready to move', '9 years old']);
  });

  it('a card says RERA no. unless the poster states approval, and keeps it under the cap', () => {
    expect(cardBadges({ ...BASE, reraNumber: 'X' })).toEqual(['RERA no.']);
    expect(cardBadges({ ...BASE, reraNumber: 'X', reraApproved: true })).toEqual(['RERA approved']);
    const crowded = cardBadges({ ...SALE_HOME, propertyAgeYears: 0 });
    expect(crowded).toHaveLength(4);
    expect(crowded).toContain('RERA approved');
    expect(crowded.at(-1)).toBe('Under a year');
  });

  it('a land listing puts the entered unit on the list card too', () => {
    const plot: PublicListing = { ...BASE, purpose: 'sale', propertyType: 'plot', plotAreaSqft: 108_900, areaUnit: 'acre', salePricePaise: 1_00_00_000_00 };
    render(
      <MemoryRouter>
        <PropertyListCard listing={plot} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/2\.5 acre/)).toBeInTheDocument();
  });
});

describe('what stays private', () => {
  it('never prints a phone, second number, unit number or brokerage, locked or not', () => {
    // Not in the contract, so a payload that carried them must still not reach the page.
    const leaky = Object.assign({}, SALE_HOME, UNDECIDED, {
      phone: '9876543210',
      secondPhone: '9123456780',
      unitNumber: 'B-404',
      exactAddress: '12 Secret Lane',
    });
    const { container } = page(leaky);
    const text = container.textContent ?? '';
    for (const secret of ['9876543210', '9123456780', 'B-404', 'Secret Lane', 'Tower Zeta', 'old temple', '150']) {
      expect(text).not.toContain(secret);
    }
    expect(container.querySelector('a[href^="tel:"]')).toBeNull();
    expect(text).not.toMatch(/brokerage/i);
  });
});

describe('the compare table', () => {
  it('lists each label once, and the first group keeps a shared label', () => {
    const rows = compareRows([SALE_HOME, OFFICE_RENT, { ...BASE, propertyType: 'plot', isMainRoadFacing: false, plotAreaSqft: 1200 }]);
    const labels = rows.map((row) => row.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(rows.find((row) => row.label === 'On a main road')?.values[1]).toBe('Yes');
  });
});

describe('amenities', () => {
  it('shows known amenities only, so free text stored before the list was enforced stays off the page', () => {
    page({ ...BASE, amenities: ['lift', 'whatsapp_9845012345'] });
    expect(screen.getByText('Lift')).toBeTruthy();
    expect(screen.queryByText(/9845012345/)).toBeNull();
  });
});
