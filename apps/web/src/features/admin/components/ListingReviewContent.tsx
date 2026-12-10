import { useState } from 'react';
import type { ModerationQueueItem } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { photoAt } from '../../../shared/lib/photo-size';

/** Longer than about three lines of the card; shorter text is shown whole. */
const CLAMP_AFTER_CHARS = 280;

type Props = Pick<
  ModerationQueueItem,
  'title' | 'listingCode' | 'description' | 'photos' | 'video' | 'voiceOver'
>;

/**
 * What the public sees, shown to the moderator before "Keep & pay". The
 * description is rendered as text: whatever a poster typed stays text here.
 */
export function ListingReviewContent({
  title,
  listingCode,
  description,
  photos,
  video,
  voiceOver,
}: Props) {
  const [isExpanded, setIsExpanded] = useState(false);
  const isLong = description.length > CLAMP_AFTER_CHARS;

  return (
    <div className="mt-4 space-y-3">
      {description ? (
        <div>
          <p
            className={`text-sm text-slate-700 whitespace-pre-line break-words ${isLong && !isExpanded ? 'line-clamp-3' : ''}`}
          >
            {description}
          </p>
          {isLong && (
            <Button
              variant="ghost"
              aria-expanded={isExpanded}
              onClick={() => setIsExpanded((was) => !was)}
              // Text lines up with the description; the 44px hit area stays.
              className="-ml-4 mt-1"
            >
              {isExpanded ? 'Show less' : 'Show all'}
            </Button>
          )}
        </div>
      ) : (
        <p className="text-sm text-slate-500 italic">No description given.</p>
      )}

      {photos.length === 0 ? (
        <p className="text-xs font-semibold text-slate-500">No photos yet.</p>
      ) : (
        <ul className="flex gap-2 overflow-x-auto pb-1" aria-label={`Photos of ${title}`}>
          {photos.map((photo, at) => (
            <li key={photo.id} className="shrink-0">
              <a
                href={photo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
              >
                <img
                  src={photoAt(photo.url, 480)}
                  alt={`Photo ${at + 1} of ${photos.length}, ${title}${photo.isCover ? ' (cover)' : ''}`}
                  loading="lazy"
                  width={112}
                  height={80}
                  className="h-20 w-28 rounded-lg object-cover bg-slate-100"
                />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      )}

      {video && (
        <video
          controls
          preload="metadata"
          aria-label={`${title}, video`}
          className="w-full max-w-sm rounded-lg bg-slate-900"
        >
          <source src={video.url} type={video.contentType} />
          <track kind="captions" />
        </video>
      )}

      {voiceOver && (
        <audio
          controls
          preload="none"
          aria-label={`${title}, voice-over`}
          className="w-full max-w-sm"
        >
          <source src={voiceOver.url} type={voiceOver.contentType} />
        </audio>
      )}

      <a
        href={`/properties/${listingCode}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center text-xs font-bold text-sky-800 underline underline-offset-2 hover:text-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
      >
        Open public page
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </div>
  );
}
