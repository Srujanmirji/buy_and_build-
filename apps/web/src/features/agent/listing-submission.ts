import type { SubmitListingRequest } from '@buybuild/contracts/types';

import { listed, toListingRequest } from '@buybuild/utils/listing-form/listing-request';
import type { AgentPropertyListing } from './types';

/** Under construction and upcoming are both sent as under construction, so both need the number. */
export function needsRera(listing: AgentPropertyListing): boolean {
  const status = listing.basicDetails.constructionStatus;
  return listing.purpose === 'sale' && status !== undefined && status !== 'ready';
}

/**
 * What the draft wizard sends when a listing is submitted.
 *
 * The rules — what counts as an answer, rent or sale, 1 RK — live in
 * `toListingRequest`, shared with the owner's post-property flow. This only
 * says where in the agent's draft each answer is kept.
 */
export function toSubmitRequest(listing: AgentPropertyListing): SubmitListingRequest {
  const { specifications: spec, pricing, basicDetails, location } = listing;
  const status = basicDetails.constructionStatus;

  return toListingRequest({
    purpose: listing.purpose,
    propertyType: spec.propertyType,
    relationship: listing.authorization.relationship,
    title: basicDetails.title,
    description: basicDetails.description,
    localityPublic: location.localityPublic,
    city: location.city,
    state: location.state,
    pincode: location.pincode,
    latitude: location.latitude,
    longitude: location.longitude,
    referralCode: listing.referralCode,
    salePricePaise: pricing.salePricePaise,
    monthlyRentPaise: pricing.monthlyRentPaise,
    maintenancePaise: pricing.maintenanceChargesPaise,
    securityDepositPaise: pricing.securityDepositPaise,
    availableFrom: pricing.availableFromDate,
    isPriceNegotiable: pricing.isPriceNegotiable,
    bedrooms: spec.bedrooms,
    bathrooms: spec.bathrooms,
    builtUpAreaSqft: spec.builtUpAreaSqft,
    furnishing: spec.furnishing,
    // Only a furnished home has items; switching back to unfurnished drops them.
    furnishingItems:
      spec.furnishing === 'semi_furnished' || spec.furnishing === 'fully_furnished' ? spec.furnishingItems : undefined,
    parking: spec.parking,
    possession: status ? (status === 'ready' ? 'ready' : 'under_construction') : undefined,
    reraNumber: basicDetails.reraNumber,
    // A new agent listing with no ticks sends none, as before.
    amenities: listed(listing.amenities),
  });
}
