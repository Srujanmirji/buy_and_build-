import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

/**
 * One trust badge per professional, never two:
 * - "BnB Assured" when they are subscribed and verified,
 * - "Verified" when they are verified only,
 * - nothing otherwise (a subscribed, unverified professional still shows
 *   their number; the badge waits for verification).
 */
export function TrustBadge({ subscribed, verified }: { subscribed: boolean; verified: boolean }) {
  if (!verified) return null;
  if (subscribed) {
    return (
      <span
        className="svc-badge svc-badge-assured"
        title="ID and business checked by Buy N Build. Number shown openly — call directly."
      >
        <span className="svc-badge-mark" aria-hidden="true">
          <MarketplaceIcon name="shield-check" />
        </span>
        BnB Assured
      </span>
    );
  }
  return (
    <span className="svc-badge svc-badge-verified" title="ID and business checked by Buy N Build.">
      <MarketplaceIcon name="shield-check" className="svc-badge-icon" />
      Verified
    </span>
  );
}
