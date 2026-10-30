import { useState } from 'react';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

interface GalleryPhoto {
  id: string;
  url: string;
}

interface ListingGalleryProps {
  title: string;
  /** Cover first, as the API returns them. */
  photos: ReadonlyArray<GalleryPhoto>;
}

// Focus rings come from the global :focus-visible rule.
const STEP_BUTTON =
  'absolute top-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-white/90 text-on-surface shadow-md flex items-center justify-center cursor-pointer transition-colors hover:bg-white';

/**
 * Every photo the poster uploaded, one at a time with a counter and a strip
 * of thumbnails. A listing with no photos shows a plain placeholder, never
 * stock imagery.
 */
export function ListingGallery({ title, photos }: ListingGalleryProps) {
  const [index, setIndex] = useState(0);
  const count = photos.length;

  if (count === 0) {
    return (
      <div className="mt-4 rounded-2xl bg-slate-100 h-64 sm:h-80 flex items-center justify-center">
        <MarketplaceIcon name="home" className="h-16 w-16 text-slate-400" />
      </div>
    );
  }

  const current = photos[Math.min(index, count - 1)];
  const step = (by: number) => setIndex((at) => (at + by + count) % count);

  return (
    <section aria-label="Photos" className="mt-4">
      <div className="relative rounded-2xl overflow-hidden bg-slate-100 h-64 sm:h-80">
        <img
          src={current.url}
          alt={count > 1 ? `${title} — photo ${index + 1} of ${count}` : title}
          className="w-full h-full object-cover"
        />
        {count > 1 && (
          <>
            <button type="button" onClick={() => step(-1)} aria-label="Previous photo" className={`${STEP_BUTTON} left-3`}>
              <MarketplaceIcon name="chevron" className="h-5 w-5 rotate-90" />
            </button>
            <button type="button" onClick={() => step(1)} aria-label="Next photo" className={`${STEP_BUTTON} right-3`}>
              <MarketplaceIcon name="chevron" className="h-5 w-5 -rotate-90" />
            </button>
            <span
              aria-hidden="true"
              className="absolute bottom-3 right-3 rounded-full bg-slate-900/75 px-2.5 py-1 text-xs font-bold text-white tabular-nums"
            >
              {index + 1} / {count}
            </span>
          </>
        )}
      </div>

      {count > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {photos.map((photo, at) => (
            <li key={photo.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(at)}
                aria-label={`Show photo ${at + 1}`}
                aria-current={at === index ? 'true' : undefined}
                className={`block h-14 w-20 rounded-lg overflow-hidden border-2 cursor-pointer transition-colors ${
                  at === index ? 'border-primary' : 'border-transparent hover:border-outline-variant'
                }`}
              >
                <img src={photo.url} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
