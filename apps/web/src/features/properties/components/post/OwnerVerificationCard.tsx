import { useEffect, useState } from 'react';
import type { IdentityVerification } from '@buybuild/contracts/types';
import { fetchIdentityVerification } from '../../../../shared/api/identity-verification.api';
import { useSession } from '../../../../shared/stores/session.store';
import { PropertyIcon } from '../PropertyIcon';

/**
 * The optional "Get verified" offer while posting. Verifying an ID with
 * DigiLocker turns "Posted by Owner" into "Verified by Buy N Build" on every listing.
 *
 * Posting never waits on it. Until the DigiLocker connection is live the API
 * says it cannot be started, and this says so plainly instead of offering a
 * button that would fail.
 */
export function OwnerVerificationCard() {
  const session = useSession();
  const [verification, setVerification] = useState<IdentityVerification | null>(null);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    fetchIdentityVerification()
      .then((result) => {
        if (!cancelled) setVerification(result);
      })
      // Optional extra: a failed check leaves the general offer showing.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [session]);

  if (verification?.isVerified) {
    return (
      <section className="property-post-verify" data-state="verified" aria-labelledby="post-verify-heading">
        <PropertyIcon name="shield" />
        <div>
          <h2 id="post-verify-heading">Your ID is verified</h2>
          <p>This listing will show the “Verified by Buy N Build” badge.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="property-post-verify" aria-labelledby="post-verify-heading">
      <PropertyIcon name="shield" />
      <div>
        <h2 id="post-verify-heading">
          Get verified <span>(optional)</span>
        </h2>
        <p>
          Verify your ID with DigiLocker using your Aadhaar and PAN, and your listings show “Verified
          by Buy N Build” instead of “Posted by Owner”. We keep only your verified name and the last four
          digits of your Aadhaar, never the documents.
        </p>
        {verification?.canStart ? null : (
          <p className="property-post-verify-soon">
            Coming soon. Post now; you can verify later and your listings update.
          </p>
        )}
      </div>
    </section>
  );
}
