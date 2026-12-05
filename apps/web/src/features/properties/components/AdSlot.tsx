import { useEffect, useRef, useState } from 'react';
import type { AdPlacement, PlacementAd } from '@buybuild/contracts/types';
import { fetchPlacementAd, recordAdImpression } from '../../../shared/api/ads.api';

/** Half the ad on screen counts as seen, the usual display-ad measure. */
const SEEN_THRESHOLD = 0.5;

interface AdSlotProps {
  placement: AdPlacement;
  /** The city the visitor is looking at. Null shows only ads aimed everywhere. */
  city: string | null;
  /** A sidebar card (image above text) or a full-width banner (image beside text). */
  variant: 'card' | 'banner';
  className?: string;
}

/**
 * One ad placement. Every placement on the site is this component.
 *
 * It renders nothing until an ad has arrived, and nothing at all when none is
 * live or the request fails: no empty box, no sample ad. The slots sit at the
 * foot of a column or below the first screen of results, so the ad appearing
 * moves nothing the visitor is reading, and the image keeps a fixed 16:9 box so
 * the card does not grow again when the picture loads.
 */
export function AdSlot({ placement, city, variant, className }: AdSlotProps) {
  const [ad, setAd] = useState<PlacementAd | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setAd(null);
    void fetchPlacementAd(placement, city, controller.signal).then((found) => {
      if (!controller.signal.aborted) setAd(found);
    });
    return () => controller.abort();
  }, [placement, city]);

  if (ad === null) return null;
  return <AdCard ad={ad} variant={variant} className={className} />;
}

function AdCard({
  ad,
  variant,
  className,
}: {
  ad: PlacementAd;
  variant: AdSlotProps['variant'];
  className?: string;
}) {
  const ref = useSeenOnce(ad.id);

  return (
    <aside
      ref={ref}
      aria-label={`Sponsored by ${ad.advertiserName}`}
      className={['property-ad', className].filter(Boolean).join(' ')}
      data-variant={variant}
      data-testid={`ad-${ad.placement}`}
    >
      {/* The whole card is one link, so the target is never smaller than the card. */}
      <a href={ad.clickUrl} rel="sponsored noopener" className="property-ad-link">
        <span className="property-ad-media">
          <img src={ad.imageUrl} alt="" width={1600} height={900} loading="lazy" decoding="async" />
        </span>
        <span className="property-ad-body">
          <span className="property-ad-label">Sponsored · {ad.advertiserName}</span>
          <span className="property-ad-headline">{ad.headline}</span>
          <span className="property-ad-cta">{ad.ctaLabel}</span>
        </span>
      </a>
    </aside>
  );
}

/**
 * Counts an impression once, the first time the ad is actually on screen.
 * A sidebar hidden on a phone, or a banner nobody scrolls to, is never counted.
 */
function useSeenOnce(adId: string) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (element === null || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        // The first entry arrives for any overlap at all, so check the ratio too.
        if (
          entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= SEEN_THRESHOLD)
        ) {
          observer.disconnect();
          recordAdImpression(adId);
        }
      },
      { threshold: SEEN_THRESHOLD },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [adId]);

  return ref;
}
