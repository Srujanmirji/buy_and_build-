import type { PublicListing } from '@buybuild/contracts/types';
import { sellerBadgeKind, type SellerBadgeKind } from '../listing-facts';
import { PropertyIcon } from './PropertyIcon';

const BADGE: Record<SellerBadgeKind, { label: string; icon: 'user' | 'shield' }> = {
  owner: { label: 'Posted by Owner', icon: 'user' },
  owner_verified: { label: 'Verified Owner · ID checked', icon: 'shield' },
  bnb_verified_agent: { label: 'Buy N Build Verified Agent', icon: 'shield' },
  agent_verified: { label: 'Posted by Agent · Verified', icon: 'shield' },
  agent: { label: 'Posted by Agent', icon: 'user' },
  builder: { label: 'Posted by Builder', icon: 'user' },
};

/** What the badge vouches for, for a screen reader and a long press. */
const MEANING: Partial<Record<SellerBadgeKind, string>> = {
  owner: 'Listed directly by the owner. Buy N Build has not verified the owner.',
  owner_verified: 'The owner verified their identity with DigiLocker. This checks who they are, not who owns the property.',
  bnb_verified_agent: 'This agent passed Buy N Build’s verification and approval.',
  agent_verified: 'Buy N Build reviewed and approved this agent’s identity and credentials.',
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
  const builderVerified = kind === 'agent_verified' && listing.listedBy === 'builder';
  const { label, icon } = BADGE[kind];

  return (
    <span className="property-seller-badge" data-kind={kind} title={MEANING[kind]}>
      <PropertyIcon name={icon} />
      {builderVerified ? 'Posted by Builder · Verified' : label}
    </span>
  );
}
