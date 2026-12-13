import { afterEach, describe, expect, it } from 'vitest';
import { toListingRequest } from '@buybuild/utils/listing-form/listing-request';
import { EMPTY_DRAFT, toFields, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { loadDraft } from '../post-draft-storage';

/** The extra details and house rules, from the form to what the API receives. */
const RENTAL: OwnerListingDraft = {
  ...EMPTY_DRAFT,
  role: 'owner' as const,
  purpose: 'rent',
  category: 'residential',
  propertyType: 'apartment',
  pincode: '580031',
  city: 'Dharwad',
  state: 'Karnataka',
  locality: 'Vidyanagar',
  price: '15,000',
  title: '2 BHK in Vidyanagar',
  isOwner: true,
};

afterEach(() => localStorage.clear());

describe('the extra details and house rules', () => {
  it('reach the request as the owner answered them', () => {
    const request = toListingRequest(
      toFields({
        ...RENTAL,
        carpetArea: '880',
        floor: 'G',
        totalFloors: '4',
        facing: 'north_east',
        ageYears: '0',
        balconies: '2',
        amenities: ['lift', 'power_backup'],
        tenants: ['family', 'company'],
        nonVeg: 'no',
        pets: 'yes',
        maintenanceIncluded: 'yes',
        waterSupply: 'borewell',
        gatedSecurity: 'yes',
        lockInMonths: '11',
        noticeMonths: '1',
      }),
    );

    expect(request).toMatchObject({
      carpetAreaSqft: 880,
      propertyFloor: 0,
      totalFloors: 4,
      facing: 'north_east',
      propertyAgeYears: 0,
      balconies: 2,
      amenities: ['lift', 'power_backup'],
      preferredTenants: ['family', 'company'],
      nonVegAllowed: false,
      petsAllowed: true,
      isMaintenanceIncluded: true,
      waterSupply: 'borewell',
      hasGatedSecurity: true,
      lockInMonths: 11,
      noticeMonths: 1,
    });
  });

  it('sends nothing for a question left unanswered', () => {
    const request = toListingRequest(toFields(RENTAL));

    expect(request.petsAllowed).toBeUndefined();
    expect(request.nonVegAllowed).toBeUndefined();
    expect(request.preferredTenants).toBeUndefined();
  });

  it('never sends house rules for a sale', () => {
    const request = toListingRequest(toFields({ ...RENTAL, purpose: 'sale', pets: 'yes', tenants: ['family'] }));

    expect(request.petsAllowed).toBeUndefined();
    expect(request.preferredTenants).toBeUndefined();
  });

  it('drops anything a saved draft holds that the form does not offer', () => {
    localStorage.setItem(
      'buybuild_owner_listing_draft_v1',
      JSON.stringify({ ...RENTAL, tenants: ['family', 'nobody'], amenities: ['lift', 'moat'] }),
    );

    expect(loadDraft()).toMatchObject({ tenants: ['family'], amenities: ['lift'] });
  });

  it('keeps only the other rooms and views the form offers, and moves an old servant-room tick', () => {
    localStorage.setItem(
      'buybuild_owner_listing_draft_v1',
      JSON.stringify({
        ...RENTAL,
        category: 'residential',
        propertyType: 'villa',
        otherRooms: ['attic'],
        overlooking: ['park', 'sea'],
        amenities: ['garden', 'servant_room'],
      }),
    );

    expect(loadDraft()).toMatchObject({ otherRooms: ['servant'], overlooking: ['park'], amenities: ['garden'] });
  });
});

describe('a home with no maintenance charge', () => {
  it('sends ₹0 maintenance and no included/extra answer', () => {
    const request = toListingRequest(toFields({ ...RENTAL, maintenanceIncluded: 'none', maintenance: '2,000' }));

    expect(request.maintenancePaise).toBe(0);
    expect(request.isMaintenanceIncluded).toBeUndefined();
  });
});
