import { useRef, useState } from 'react';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { ICON_TIP } from '../../../shared/lib/icon-tip';
import type { ListingPhotoTag } from '@buybuild/contracts/types';
import { PHOTO_TAG_LABELS } from '../../../shared/lib/photo-tags';
import { photoAt, photoSrcSet } from '../../../shared/lib/photo-size';

interface GalleryPhoto {
  id: string;
  url: string;
  /** What it shows, when the poster said. */
  tag?: ListingPhotoTag | null;
}

interface ListingGalleryProps {
  title: string;
  /** Cover first, as the API returns them. */
  photos: ReadonlyArray<GalleryPhoto>;
}

/** Photos beside the cover on a wide screen; the last one counts the rest. */
const MOSAIC_TILES = 4;

/**
 * A photo as wide as the screen. The main one is in both the swipe strip and the
 * mosaic, of which CSS shows one: asking alike, they download one file.
 */
function fullWidthSources(url: string) {
  const srcSet = photoSrcSet(url);
  return { srcSet, sizes: srcSet && '100vw', src: photoAt(url, 1600) };
}

/**
 * Every photo the poster uploaded. On a wide screen the cover sits large with
 * up to four more beside it; on a phone they swipe. Any photo opens a full
 * screen viewer with a counter, arrows and thumbnails. A listing with no
 * photos shows a plain placeholder, never stock imagery.
 *
 * Photos only; ListingMedia below adds a Photos / Video switch when the
 * listing has a video.
 */
export function ListingGallery({ title, photos }: ListingGalleryProps) {
  const [index, setIndex] = useState(0);
  const [swipeAt, setSwipeAt] = useState(0);
  const viewer = useRef<HTMLDialogElement>(null);
  const count = photos.length;

  if (count === 0) {
    return (
      <div className="property-gallery-empty">
        <MarketplaceIcon name="home" className="h-16 w-16" />
        <p>No photos yet</p>
      </div>
    );
  }

  const current = photos[Math.min(index, count - 1)];
  const step = (by: number) => setIndex((at) => (at + by + count) % count);
  const open = (at: number) => {
    setIndex(at);
    viewer.current?.showModal();
  };
  const tiles = photos.slice(1, 1 + MOSAIC_TILES);
  const hiddenCount = count - 1 - tiles.length;
  const photoName = (at: number) => {
    const tag = photos[at]?.tag;
    return `${tag ? `${PHOTO_TAG_LABELS[tag]} — ` : ''}${title}, photo ${at + 1} of ${count}`;
  };

  return (
    <section aria-label="Photos" className="property-gallery">
      {/* Phone: one photo per screen width, swiped. */}
      <div className="property-gallery-swipe">
        <ul
          onScroll={(event) => {
            const strip = event.currentTarget;
            setSwipeAt(Math.round(strip.scrollLeft / strip.clientWidth));
          }}
        >
          {photos.map((photo, at) => (
            <li key={photo.id}>
              <button type="button" onClick={() => open(at)} aria-label={`Open ${photoName(at)}`}>
                <img
                  {...fullWidthSources(photo.url)}
                  alt=""
                  loading={at === 0 ? undefined : 'lazy'}
                  fetchPriority={at === 0 ? 'high' : undefined}
                />
              </button>
            </li>
          ))}
        </ul>
        {count > 1 && (
          <span aria-hidden="true" className="property-gallery-count">
            {swipeAt + 1} / {count}
          </span>
        )}
      </div>

      {/* Wide screen: the cover and up to four more. */}
      <div className="property-gallery-mosaic" data-tiles={tiles.length}>
        <button type="button" onClick={() => open(0)} aria-label={`Open ${photoName(0)}`}>
          <img {...fullWidthSources(photos[0].url)} alt="" fetchPriority="high" />
          <span className="property-gallery-chip">
            <MarketplaceIcon name="camera" className="h-4 w-4" />
            {count === 1 ? '1 photo' : `All ${count} photos`}
          </span>
        </button>
        {tiles.map((photo, at) => {
          const showsRest = at === tiles.length - 1 && hiddenCount > 0;
          return (
            <button
              key={photo.id}
              type="button"
              onClick={() => open(at + 1)}
              aria-label={showsRest ? `Open all ${count} photos` : `Open ${photoName(at + 1)}`}
            >
              <img src={photoAt(photo.url, 480)} alt="" loading="lazy" />
              {showsRest && <span className="property-gallery-rest">+{hiddenCount} photos</span>}
            </button>
          );
        })}
      </div>

      {/* A native modal: Esc closes it and focus returns to the photo that opened it. */}
      <dialog
        ref={viewer}
        aria-label={`${title}, photos`}
        className="property-photo-viewer"
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') step(-1);
          if (event.key === 'ArrowRight') step(1);
        }}
      >
        <header>
          <p aria-live="polite">
            {index + 1} / {count}
          </p>
          <button type="button" onClick={() => viewer.current?.close()} className="property-photo-close">
            <MarketplaceIcon name="close" className="h-5 w-5" />
            Close
          </button>
        </header>
        <div className="property-photo-stage">
          <img src={photoAt(current.url, 1600)} alt={photoName(index)} loading="lazy" />
          {count > 1 && (
            <>
              <button type="button" onClick={() => step(-1)} aria-label="Previous photo" data-tip="Previous photo" data-side="prev" className={`${ICON_TIP} after:!left-0 after:!right-auto`}>
                <MarketplaceIcon name="chevron" className="h-6 w-6 rotate-90" />
              </button>
              <button type="button" onClick={() => step(1)} aria-label="Next photo" data-tip="Next photo" data-side="next" className={ICON_TIP}>
                <MarketplaceIcon name="chevron" className="h-6 w-6 -rotate-90" />
              </button>
            </>
          )}
        </div>
        {count > 1 && (
          <ul className="property-photo-thumbs">
            {photos.map((photo, at) => (
              <li key={photo.id}>
                <button
                  type="button"
                  onClick={() => setIndex(at)}
                  aria-label={`Show photo ${at + 1}`}
                  aria-current={at === index ? 'true' : undefined}
                >
                  <img src={photoAt(photo.url, 480)} alt="" loading="lazy" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </dialog>
    </section>
  );
}

/**
 * Photos, and the listing's video when it has one, behind a Photos / Video
 * switch. With no video this is just the gallery: no tab for nothing.
 */
export function ListingMedia({
  title,
  photos,
  video,
}: ListingGalleryProps & { video: { url: string; contentType: string } | null | undefined }) {
  const [showing, setShowing] = useState<'photos' | 'video'>('photos');
  if (!video) return <ListingGallery title={title} photos={photos} />;

  return (
    <div className="property-media">
      <div className="property-media-switch" role="group" aria-label="Show">
        <button type="button" aria-pressed={showing === 'photos'} onClick={() => setShowing('photos')}>
          <MarketplaceIcon name="camera" className="h-4 w-4" />
          Photos
        </button>
        <button type="button" aria-pressed={showing === 'video'} onClick={() => setShowing('video')}>
          <MarketplaceIcon name="monitor" className="h-4 w-4" />
          Video
        </button>
      </div>
      {showing === 'photos' ? (
        <ListingGallery title={title} photos={photos} />
      ) : (
        <video
          className="property-media-video"
          controls
          preload="metadata"
          poster={photoAt(photos[0]?.url, 1600)}
          aria-label={`${title}, video`}
        >
          <source src={video.url} type={video.contentType} />
          <track kind="captions" />
        </video>
      )}
    </div>
  );
}
