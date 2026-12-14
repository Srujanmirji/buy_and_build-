import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { listingStrength, previewListing } from '@buybuild/utils/listing-form/post-preview';
import { PropertyCard } from '../PropertyCard';

interface PostPreviewProps {
  draft: OwnerListingDraft;
  photoCount: number;
  coverUrl: string | null;
  /** On a phone the card only earns its space on the last step. */
  showCardOnPhone: boolean;
}

/**
 * Beside the form: how complete the listing is with the next thing worth
 * adding, and the card exactly as buyers will see it in search.
 */
export function PostPreview({ draft, photoCount, coverUrl, showCardOnPhone }: PostPreviewProps) {
  const { percent, tips } = listingStrength(draft, photoCount);

  return (
    <>
      <section className="property-post-strength" aria-labelledby="post-strength-heading">
        <div className="property-post-strength-head">
          <h2 id="post-strength-heading">Listing strength</h2>
          <span>{percent}%</span>
        </div>
        <div
          className="property-post-strength-track"
          role="progressbar"
          aria-labelledby="post-strength-heading"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <span style={{ transform: `scaleX(${percent / 100})` }} />
        </div>
        {tips.length > 0 ? (
          <ul>
            {tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        ) : (
          <p>Complete. Buyers have everything they need to decide.</p>
        )}
      </section>

      <section
        className="property-post-sample"
        data-phone={showCardOnPhone ? 'show' : 'hide'}
        aria-labelledby="post-sample-heading"
      >
        <h2 id="post-sample-heading">How buyers will see it</h2>
        {/* A picture of the card, not a working one: nothing in it is clickable. */}
        <div inert>
          <PropertyCard listing={previewListing(draft, coverUrl)} />
        </div>
      </section>
    </>
  );
}
