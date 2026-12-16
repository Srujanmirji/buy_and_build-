import { describe, expect, it } from 'vitest';
import type { PublicListing } from '@buybuild/contracts/types';
import { floorLabel, houseRules, humanise, listingFacts, ratePerSqft, sellerBadgeKind, versusMedian } from '../listing-facts';
import { placeName } from '../../../shared/lib/place-name';

const BASE: PublicListing = {
  id: 'uuid-1',
  listingCode: 'PROP-2026-000001',
  title: '2 BHK in Unkal',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Unkal',
  city: 'Hubballi',
  state: 'Karnataka',
  isVerified: false,
  isAvailable: true,
  publishedAt: '2026-10-01T00:00:00.000Z',
};

describe('floorLabel', () => {
  it('reads like a person would say it', () => {
    expect(floorLabel(0, 4)).toBe('Ground of 4');
    expect(floorLabel(2, 4)).toBe('2nd of 4');
    expect(floorLabel(11, 14)).toBe('11th of 14');
    expect(floorLabel(23, null)).toBe('23rd');
  });

  it('says nothing when the poster gave no floor', () => {
    expect(floorLabel(null, 4)).toBeNull();
  });
});

describe('humanise', () => {
  it('turns a stored value into words', () => {
    expect(humanise('north_east')).toBe('North east');
    expect(humanise('commercial_office')).toBe('Commercial office');
  });
});

describe('listingFacts', () => {
  it('lists only what the poster told us', () => {
    expect(listingFacts(BASE)).toEqual([]);
  });

  it('describes a flat in the order a buyer checks it', () => {
    const facts = listingFacts({
      ...BASE,
      builtUpAreaSqft: 1260,
      carpetAreaSqft: 980,
      propertyFloor: 2,
      totalFloors: 4,
      facing: 'south_east',
      propertyAgeYears: 3,
      balconies: 3,
      furnishing: 'fully_furnished',
      parking: 'four_wheeler',
      possessionStatus: 'ready',
      ownershipType: 'cooperative_society',
    });

    expect(facts.map((fact) => fact.label)).toEqual([
      'Built-up area',
      'Carpet area',
      'Floor',
      'Facing',
      'Age',
      'Balconies',
      'Furnishing',
      'Parking',
      'Possession',
      'Ownership',
    ]);
    expect(facts).toContainEqual({ label: 'Floor', value: '2nd of 4' });
    expect(facts).toContainEqual({ label: 'Facing', value: 'South east' });
    expect(facts).toContainEqual({ label: 'Furnishing', value: 'Fully furnished' });
    expect(facts).toContainEqual({ label: 'Parking', value: 'Car' });
    expect(facts).toContainEqual({ label: 'Possession', value: 'Ready to move' });
    expect(facts).toContainEqual({ label: 'Ownership', value: 'Co-operative society' });
  });

  it('calls a brand-new building new rather than zero years old', () => {
    expect(listingFacts({ ...BASE, propertyAgeYears: 0 })).toContainEqual({
      label: 'Age',
      value: 'Under a year',
    });
  });

  it('gives a house its plot as well as its built-up area', () => {
    const facts = listingFacts({ ...BASE, propertyType: 'villa', builtUpAreaSqft: 1800, plotAreaSqft: 2400 });

    expect(facts).toContainEqual({ label: 'Plot area', value: expect.stringContaining('2,400') });
  });

  it('does not repeat a plot area the headline already shows', () => {
    const facts = listingFacts({ ...BASE, propertyType: 'plot', plotAreaSqft: 2400 });

    expect(facts.map((fact) => fact.label)).not.toContain('Plot area');
  });

  it('says plainly when there is no parking', () => {
    expect(listingFacts({ ...BASE, parking: 'none' })).toContainEqual({
      label: 'Parking',
      value: 'None',
    });
  });
});

describe('placeName', () => {
  it('names the locality and the city', () => {
    expect(placeName('Vidyanagar', 'Hubballi')).toBe('Vidyanagar, Hubballi');
  });

  // India Post names many areas after their town: "Dharwad Vidyagiri".
  it('does not say the city twice when the locality already starts with it', () => {
    expect(placeName('Dharwad Vidyagiri', 'Dharwad')).toBe('Dharwad Vidyagiri');
    expect(placeName('dharwad', 'Dharwad')).toBe('dharwad');
  });

  it('keeps a locality that merely begins with the same letters', () => {
    expect(placeName('Dharwadkar Colony', 'Dharwad')).toBe('Dharwadkar Colony, Dharwad');
  });
});

describe('ratePerSqft', () => {
  it('prices a flat by its built-up area', () => {
    expect(ratePerSqft({ ...BASE, salePricePaise: 60_00_000_00, builtUpAreaSqft: 1200 })).toBe(5000);
    expect(ratePerSqft({ ...BASE, salePricePaise: 60_00_000_00, builtUpAreaSqft: undefined, carpetAreaSqft: 1200 })).toBe(5000);
  });

  it('prices a plot by its plot area', () => {
    expect(ratePerSqft({ ...BASE, propertyType: 'plot', salePricePaise: 1_00_00_000_00, plotAreaSqft: 2000 })).toBe(5000);
  });

  it('gives no rate for a rental, or without a price and an area', () => {
    expect(ratePerSqft({ ...BASE, purpose: 'rent', monthlyRentPaise: 15_000_00, builtUpAreaSqft: 900 })).toBeNull();
    expect(ratePerSqft({ ...BASE, builtUpAreaSqft: 900 })).toBeNull();
  });
});

describe('houseRules', () => {
  const RENTAL: PublicListing = { ...BASE, purpose: 'rent', monthlyRentPaise: 15_000_00, salePricePaise: null };

  it('says nothing the owner did not answer', () => {
    expect(houseRules(RENTAL)).toEqual([]);
  });

  it('puts the owner’s answers in words', () => {
    expect(
      houseRules({
        ...RENTAL,
        preferredTenants: ['family', 'company'],
        nonVegAllowed: false,
        petsAllowed: true,
        isMaintenanceIncluded: true,
        lockInMonths: 11,
        noticeMonths: 1,
      }),
    ).toEqual([
      { label: 'Who can rent', value: 'Family, Company lease' },
      { label: 'Non-veg cooking', value: 'Not allowed' },
      { label: 'Pets', value: 'Allowed' },
      { label: 'Maintenance', value: 'Included in rent' },
      { label: 'Lock-in', value: '11 months' },
      { label: 'Notice period', value: '1 month' },
    ]);
  });

  it('prefers a PG\u2019s notice and lock-in in days over months', () => {
    const rules = houseRules({ ...RENTAL, propertyType: 'pg', noticeMonths: 1, lockInMonths: 2, pgNoticeDays: 60, pgLockInDays: 0 });
    expect(rules).toContainEqual({ label: 'Notice period', value: '60 days' });
    expect(rules).toContainEqual({ label: 'Lock-in', value: 'None' });
  });

  it('has no house rules for a sale', () => {
    expect(houseRules({ ...BASE, petsAllowed: true })).toEqual([]);
  });
});

describe('water and security in the details', () => {
  it('lists them with the other facts', () => {
    const facts = listingFacts({ ...BASE, waterSupply: 'both', hasGatedSecurity: true });
    expect(facts).toContainEqual({ label: 'Water supply', value: 'Corporation and borewell' });
    expect(facts).toContainEqual({ label: 'Gated security', value: 'Yes' });
  });
});

describe('other rooms and views in the details', () => {
  it('lists them in words, in the form\'s order', () => {
    const facts = listingFacts({ ...BASE, otherRooms: ['study', 'pooja'], overlooking: ['park', 'main_road'] });
    expect(facts).toContainEqual({ label: 'Other rooms', value: 'Pooja room, Study room' });
    expect(facts).toContainEqual({ label: 'Overlooks', value: 'Park, Main road' });
  });

  it('says nothing when none were given', () => {
    const labels = listingFacts({ ...BASE, otherRooms: [], overlooking: undefined }).map((fact) => fact.label);
    expect(labels).not.toContain('Other rooms');
    expect(labels).not.toContain('Overlooks');
  });

  it('leaves out what a home changed to an office still holds', () => {
    const office = { ...BASE, propertyType: 'commercial_office' as const, otherRooms: ['pooja' as const], overlooking: ['park' as const] };
    const labels = listingFacts(office).map((fact) => fact.label);
    expect(labels).not.toContain('Other rooms');
    expect(labels).not.toContain('Overlooks');
  });
});

describe('no maintenance charge', () => {
  it('reads as None in the house rules', () => {
    expect(houseRules({ ...BASE, purpose: 'rent', maintenancePaise: 0 })).toContainEqual({ label: 'Maintenance', value: 'None' });
  });
});

describe('versusMedian', () => {
  it('says how far a price is from the median, rounded', () => {
    expect(versusMedian(5_000, 6_000)).toBe('17% below the median');
    expect(versusMedian(7_200, 6_000)).toBe('20% above the median');
  });

  it('calls a near miss the median', () => {
    expect(versusMedian(6_150, 6_000)).toBe('about the median');
  });

  it('compares nothing when either side is missing', () => {
    expect(versusMedian(null, 6_000)).toBeNull();
    expect(versusMedian(5_000, null)).toBeNull();
  });
});

describe('sellerBadgeKind', () => {
  it('marks an owner without a checkmark, verified listing or not', () => {
    expect(sellerBadgeKind({ listedBy: 'owner', postedByApprovedAgent: true })).toBe('owner');
  });

  it('verifies an owner only on a passed DigiLocker check', () => {
    expect(sellerBadgeKind({ listedBy: 'owner', postedByVerifiedOwner: true })).toBe('owner_verified');
    expect(sellerBadgeKind({ listedBy: 'owner', postedByVerifiedOwner: false })).toBe('owner');
    expect(sellerBadgeKind({ listedBy: 'owner' })).toBe('owner');
    // An agent's ID check is not the agent approval.
    expect(sellerBadgeKind({ listedBy: 'agent', postedByVerifiedOwner: true })).toBe('agent');
  });

  it('calls an agent verified only when the review approved them', () => {
    expect(sellerBadgeKind({ listedBy: 'agent', postedByApprovedAgent: true })).toBe('agent_verified');
    expect(sellerBadgeKind({ listedBy: 'builder', postedByApprovedAgent: true })).toBe('agent_verified');
  });

  it('never assumes approval when it is missing or false', () => {
    expect(sellerBadgeKind({ listedBy: 'agent', postedByApprovedAgent: false })).toBe('agent');
    expect(sellerBadgeKind({ listedBy: 'agent' })).toBe('agent');
    expect(sellerBadgeKind({ listedBy: 'builder' })).toBe('builder');
  });

  it('shows no badge when who posted it is unknown', () => {
    expect(sellerBadgeKind({})).toBeNull();
  });

  it('gives the Buy N Build Verified Agent badge only to a designated agent', () => {
    expect(sellerBadgeKind({ listedBy: 'agent', postedByApprovedAgent: true, postedByBnbVerifiedAgent: true })).toBe(
      'bnb_verified_agent',
    );
    // Never to an owner, whatever the flags say.
    expect(sellerBadgeKind({ listedBy: 'owner', postedByBnbVerifiedAgent: true })).toBe('owner');
    expect(sellerBadgeKind({ listedBy: 'agent', postedByBnbVerifiedAgent: false, postedByApprovedAgent: true })).toBe(
      'agent_verified',
    );
  });

});
