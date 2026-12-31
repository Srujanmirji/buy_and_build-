import type { PublicListing } from '@buybuild/contracts/types';
import { sellerBadgeKind, type SellerBadgeKind } from '../listing-facts';
import { PropertyIcon } from './PropertyIcon';

// Only an owner is called verified; an agent or builder our team has checked is "checked".
const BADGE: Record<SellerBadgeKind, { label: string; icon: 'user' | 'shield' }> = {
  owner: { label: 'Posted by Owner', icon: 'user' },
  owner_verified: { label: 'Verified by Buy N Build', icon: 'shield' },
  bnb_verified_agent: { label: 'Checked by Buy N Build', icon: 'shield' },
  agent: { label: 'Posted by Agent', icon: 'user' },
  builder: { label: 'Posted by Builder', icon: 'user' },
};

/** What the badge vouches for, for a screen reader and a long press. */
const MEANING: Partial<Record<SellerBadgeKind, string>> = {
  owner: 'Listed directly by the owner. Buy N Build has not verified the owner.',
  owner_verified: 'The owner verified their identity with DigiLocker. This checks who they are, not who owns the property.',
  bnb_verified_agent: 'Our team has checked and approved who posted this listing.',
};

interface SellerVerificationBadgeProps {
  listing: Pick<PublicListing, 'listedBy' | 'postedByApprovedAgent' | 'postedByVerifiedOwner' | 'postedByBnbVerifiedAgent'>;
}

/**
 * The listing's one seller-status badge. The status comes from the API's
 * review fields only, and changes nothing about who may see the number.
 */
export function SellerVerificationBadge({ listing }: SellerVerificationBadgeProps) {
  const kind = sellerBadgeKind(listing);
  if (!kind) return null;
  const { label, icon } = BADGE[kind];

  return (
    <span className="property-seller-badge" data-kind={kind} title={MEANING[kind]}>
      <PropertyIcon name={icon} />
      {label}
    </span>
  );
}
