import { useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { fetchPublicListing } from './listings.search';
import { PublicListingDetail } from './components/PublicListingDetail';

/**
 * The detail page for one listing.
 *
 * This used to serve two sources. A slug matching `lodha-bellevue` or
 * `prestige-high-fields` rendered a rich page — gallery, amenities, nearby
 * landmarks, floor configurations, builder and possession date — from a
 * hand-written fixture, and everything else fell through to the database.
 *
 * None of those fields exist on a listing. Not in the contract, not in
 * `estate.listings`, not in anything a seller can enter. So the rich half
 * could only ever render those two invented properties, which were live and
 * indistinguishable from real ones to anyone who typed the URL, while every
 * actual listing took the other path.
 *
 * When listings can carry photos and amenities, that page gets built against
 * the shape they actually have — the same reason the invented KYC review
 * interface was not reproduced when that queue became real.
 */
export function PropertyDetailPage() {
  const { propertySlug } = useParams();
  const [listing, setListing] = useState<PublicListing | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(true);

  useEffect(() => {
    if (!propertySlug) return;

    let isCurrent = true;
    setIsLookingUp(true);

    fetchPublicListing(propertySlug)
      .then((found) => {
        if (!isCurrent) return;

        setListing(found);
        if (found === null) return;

        document.title = `${found.title} — Buy N Build`;
        document.documentElement.scrollTop = 0;
      })
      .catch(() => {
        if (isCurrent) setListing(null);
      })
      .finally(() => {
        if (isCurrent) setIsLookingUp(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [propertySlug]);

  if (isLookingUp) {
    return (
      <div
        role="status"
        className="bg-surface min-h-screen py-24 text-center text-sm font-bold text-on-surface-variant"
      >
        Loading listing…
      </div>
    );
  }

  if (listing === null) return <Navigate to="/properties" replace />;

  return <PublicListingDetail listing={listing} />;
}
