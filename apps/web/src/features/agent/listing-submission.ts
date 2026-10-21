import type { SubmitListingRequest } from '@buybuild/contracts/types';

import type { AgentPropertyListing } from './types';

/** A positive whole number, or nothing — 0 and blanks mean "not said". */
function count(value: number | undefined): number | undefined {
  return value !== undefined && Number.isInteger(value) && value > 0 ? value : undefined;
}

const PARKING = ['none', 'two_wheeler', 'four_wheeler', 'both'] as const;

/**
 * What the draft wizard sends when a listing is submitted.
 *
 * Only what the agent actually said. A field the wizard defaulted and never
 * showed is not sent — that is how every listing came to claim "unfurnished".
 * Undefined keys are dropped by JSON.stringify, so an unanswered question
 * reaches the server as no answer at all.
 */
export function toSubmitRequest(listing: AgentPropertyListing): SubmitListingRequest {
  const { specifications: spec, pricing, basicDetails, location } = listing;
  const isSale = listing.purpose === 'sale';
  const pincode = location.pincode?.trim();
  const referralCode = listing.referralCode?.trim().toUpperCase();
  const amenities = listing.amenities.map((amenity) => amenity.trim()).filter(Boolean);

  return {
    title: basicDetails.title.trim(),
    description: basicDetails.description?.trim() || undefined,
    purpose: listing.purpose,
    propertyType: spec.propertyType,
    localityPublic: location.localityPublic.trim(),
    city: location.city.trim(),
    state: location.state.trim(),
    relationship: listing.authorization.relationship,
    pincode: pincode || undefined,
    referralCode: referralCode || undefined,

    salePricePaise: isSale ? count(pricing.salePricePaise) : undefined,
    monthlyRentPaise: isSale ? undefined : count(pricing.monthlyRentPaise),
    maintenancePaise: count(pricing.maintenanceChargesPaise),
    securityDepositPaise: isSale ? undefined : count(pricing.securityDepositPaise),
    availableFrom: isSale ? undefined : pricing.availableFromDate || undefined,
    isPriceNegotiable: pricing.isPriceNegotiable,

    // 0 is a real answer here: a 1 RK has no separate bedroom.
    bedrooms: spec.bedrooms === 0 ? 0 : count(spec.bedrooms),
    bathrooms: count(spec.bathrooms),
    builtUpAreaSqft: count(spec.builtUpAreaSqft),
    furnishing: spec.furnishing,
    // Older drafts defaulted to 'covered', which the API never accepted; that
    // was a guess, not an answer, so it is not sent.
    parking: PARKING.find((value) => value === spec.parking),
    possessionStatus:
      isSale && basicDetails.constructionStatus
        ? basicDetails.constructionStatus === 'ready'
          ? 'ready'
          : 'under_construction'
        : undefined,
    amenities: amenities.length ? amenities : undefined,
  };
}
