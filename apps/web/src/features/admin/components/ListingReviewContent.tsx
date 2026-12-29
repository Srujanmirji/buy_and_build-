import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { ListingPhoto, ModerationQueueItem } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { removeListingPhotoByAdmin } from '../../../shared/api/listings.api';
import { PHOTO_TAG_LABELS } from '../../../shared/lib/photo-tags';
import { photoAt } from '../../../shared/lib/photo-size';
import { reviewFactGroups, type ReviewItem } from '../listing-review-facts';

/** Longer than about three lines of the card; shorter text is shown whole. */
const CLAMP_AFTER_CHARS = 280;

/** What the API takes as the reason a photo, video or voice-over was removed. */
const REASON_MIN = 3;
const REASON_MAX = 300;

type Props = Pick<
  ModerationQueueItem,
  'title' | 'listingCode' | 'description' | 'photos' | 'video' | 'voiceOver' | 'videoUrl'
> & {
  listingId: string;
  /** False for a listing hidden until approval: it has no page to open yet. */
  hasPublicPage: boolean;
  /** The whole queue entry, for every field the post form collects. */
  item?: ReviewItem;
};

/**
 * What the public sees, or will see, shown to the moderator before deciding. The
 * description is rendered as text: whatever a poster typed stays text here.
 */
export function ListingReviewContent({
  listingId,
  title,
  listingCode,
  description,
  photos,
  video,
  voiceOver,
  videoUrl,
  hasPublicPage,
  item,
}: Props) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [announcement, setAnnouncement] = useState('');
  const statusRef = useRef<HTMLParagraphElement>(null);
  const isLong = description.length > CLAMP_AFTER_CHARS;

  // Removed here leaves the strip at once. A removed cover passes to the next
  // photo, as the server does.
  const left = photos.filter((photo) => !removed.has(photo.id));
  const coverGone = photos.some((photo) => photo.isCover && removed.has(photo.id));
  const livePhotos = left
    .filter((photo) => photo.kind === 'photo')
    .map((photo, at) => (coverGone && at === 0 ? { ...photo, isCover: true } : photo));
  const floorPlans = left.filter((photo) => photo.kind === 'floor_plan');
  // Said aloud, and where focus lands when the strip has nothing left to focus.
  const removedFrom = (noun: string) => (id: string, hasNeighbour: boolean) => {
    setRemoved((was) => new Set(was).add(id));
    setAnnouncement(`${noun} removed.`);
    if (!hasNeighbour) requestAnimationFrame(() => statusRef.current?.focus());
  };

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

      {livePhotos.length === 0 ? (
        <p className="text-xs font-semibold text-slate-500">No photos yet.</p>
      ) : (
        <MediaStrip
          listingId={listingId}
          title={title}
          label={`Photos of ${title}`}
          noun="Photo"
          items={livePhotos}
          onRemoved={removedFrom('Photo')}
        />
      )}

      {floorPlans.length > 0 && (
        <MediaStrip
          listingId={listingId}
          title={title}
          label={`Floor plans of ${title}`}
          noun="Floor plan"
          items={floorPlans}
          onRemoved={removedFrom('Floor plan')}
        />
      )}
      <p ref={statusRef} role="status" tabIndex={-1} className="text-xs font-semibold text-slate-600">
        {announcement}
      </p>

      {video && !removed.has(video.id) && (
        <RemovableClip listingId={listingId} mediaId={video.id} noun="Video" onRemoved={removedFrom('Video')}>
          <video
            controls
            preload="metadata"
            aria-label={`${title}, video`}
            className="w-full max-w-sm rounded-lg bg-slate-900"
          >
            <source src={video.url} type={video.contentType} />
            <track kind="captions" />
          </video>
        </RemovableClip>
      )}

      {voiceOver && !removed.has(voiceOver.id) && (
        <RemovableClip
          listingId={listingId}
          mediaId={voiceOver.id}
          noun="Voice-over"
          onRemoved={removedFrom('Voice-over')}
        >
          <audio
            controls
            preload="none"
            aria-label={`${title}, voice-over`}
            className="w-full max-w-sm"
          >
            <source src={voiceOver.url} type={voiceOver.contentType} />
          </audio>
        </RemovableClip>
      )}

      {videoUrl && (
        <a
          href={videoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center text-xs font-bold text-sky-800 underline underline-offset-2 hover:text-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
        >
          YouTube video
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}

      {item && <ListingFacts item={item} />}

      {hasPublicPage && (
        <a
          href={`/properties/${listingCode}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center text-xs font-bold text-sky-800 underline underline-offset-2 hover:text-sky-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
        >
          Open public page
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}
    </div>
  );
}

/** Every field the poster filled in, in groups, so nothing is judged unseen. */
function ListingFacts({ item }: { item: ReviewItem }) {
  const headingId = useId();
  const groups = reviewFactGroups(item);
  return (
    <section aria-labelledby={headingId} className="space-y-3 border-t border-slate-100 pt-3">
      <h3 id={headingId} className="text-[11px] font-black uppercase tracking-wider text-slate-500">
        Everything the poster entered
      </h3>
      {groups.map((group) => (
        <div key={group.title}>
          <h4
            className={`text-xs font-black ${group.title === 'Staff only' ? 'text-rose-900' : 'text-slate-800'}`}
          >
            {group.title}
            {group.title === 'Staff only' && (
              <span className="font-semibold"> (never shown to buyers)</span>
            )}
          </h4>
          <dl className="mt-1 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
            {group.rows.map((row) => (
              <div key={row.label} className="flex flex-wrap gap-x-2">
                <dt className="font-semibold text-slate-600">{row.label}:</dt>
                <dd className="min-w-0 break-words font-bold text-slate-900">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </section>
  );
}

/**
 * One strip of photos or floor plans, each with a Remove that asks for the
 * reason the owner will read. The form opens under the strip, for one item.
 */
function MediaStrip({
  listingId,
  title,
  label,
  noun,
  items,
  onRemoved,
}: {
  listingId: string;
  title: string;
  label: string;
  noun: 'Photo' | 'Floor plan';
  items: ListingPhoto[];
  onRemoved: (id: string, hasNeighbour: boolean) => void;
}) {
  const baseId = useId();
  const formId = `${baseId}-form`;
  const toggleId = (id: string) => `${baseId}-toggle-${id}`;
  const [openId, setOpenId] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const open = items.find((item) => item.id === openId);
  const openAt = open ? items.indexOf(open) + 1 : 0;

  const close = (focusId: string | null = openId) => {
    setOpenId(null);
    if (focusId) document.getElementById(toggleId(focusId))?.focus();
  };

  const confirm = async (reason: string) => {
    if (!open) return;
    await removeListingPhotoByAdmin(listingId, open.id, reason);
    // Its button goes with it; the reader lands on the one beside it.
    const beside = items[items.indexOf(open) + 1] ?? items[items.indexOf(open) - 1];
    setOpenId(null);
    onRemoved(open.id, Boolean(beside));
    if (beside) requestAnimationFrame(() => document.getElementById(toggleId(beside.id))?.focus());
  };

  return (
    <div className="space-y-2">
      <ul className="flex gap-2 overflow-x-auto pb-1" aria-label={label}>
        {items.map((item, at) => (
          <li key={item.id} className="shrink-0 w-28 space-y-1">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
            >
              <img
                src={photoAt(item.url, 480)}
                alt={`${noun} ${at + 1} of ${items.length}, ${title}${item.isCover ? ' (cover)' : ''}`}
                loading="lazy"
                width={112}
                height={80}
                className="h-20 w-28 rounded-lg object-cover bg-slate-100"
              />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            {item.tag && <p className="text-xs font-semibold text-slate-600">{PHOTO_TAG_LABELS[item.tag]}</p>}
            <button
              type="button"
              id={toggleId(item.id)}
              aria-expanded={openId === item.id}
              aria-controls={formId}
              aria-label={`Remove ${noun.toLowerCase()} ${at + 1}`}
              disabled={isBusy}
              onClick={() => (openId === item.id ? close() : setOpenId(item.id))}
              className="min-h-11 w-full rounded-lg border border-slate-300 text-xs font-bold text-rose-800 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
            >
              Remove
            </button>
          </li>
        ))}
      </ul>

      {open && (
        <RemovalForm
          key={open.id}
          id={formId}
          what={`${noun} ${openAt}`}
          failure={`Could not remove that ${noun.toLowerCase()}.`}
          onBusy={setIsBusy}
          onConfirm={confirm}
          onCancel={() => close()}
        />
      )}
    </div>
  );
}

/** A video or voice-over, with a Remove that asks for the reason the owner will read. */
function RemovableClip({
  listingId,
  mediaId,
  noun,
  onRemoved,
  children,
}: {
  listingId: string;
  mediaId: string;
  noun: 'Video' | 'Voice-over';
  onRemoved: (id: string, hasNeighbour: boolean) => void;
  children: ReactNode;
}) {
  const baseId = useId();
  const formId = `${baseId}-form`;
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const close = () => {
    setIsOpen(false);
    toggleRef.current?.focus();
  };

  const confirm = async (reason: string) => {
    await removeListingPhotoByAdmin(listingId, mediaId, reason);
    onRemoved(mediaId, false);
  };

  return (
    <div className="space-y-2">
      {children}
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={formId}
        aria-label={`Remove ${noun.toLowerCase()}`}
        disabled={isBusy}
        onClick={() => (isOpen ? close() : setIsOpen(true))}
        className="min-h-11 rounded-lg border border-slate-300 px-4 text-xs font-bold text-rose-800 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
      >
        Remove
      </button>
      {isOpen && (
        <RemovalForm
          id={formId}
          what={noun}
          failure={`Could not remove that ${noun.toLowerCase()}.`}
          onBusy={setIsBusy}
          onConfirm={confirm}
          onCancel={close}
        />
      )}
    </div>
  );
}

/** The reason the owner will read, and the confirm that removes the item. */
function RemovalForm({
  id,
  what,
  failure,
  onBusy,
  onConfirm,
  onCancel,
}: {
  id: string;
  /** What goes, as the hint says it: "Photo 2", "Video". */
  what: string;
  failure: string;
  onBusy: (isBusy: boolean) => void;
  onConfirm: (reason: string) => Promise<void>;
  onCancel: () => void;
}) {
  const baseId = useId();
  const reasonId = `${baseId}-reason`;
  const hintId = `${baseId}-hint`;
  const errorId = `${baseId}-error`;
  const [reason, setReason] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');
  const trimmed = reason.trim();

  const busy = (is: boolean) => {
    setIsBusy(is);
    onBusy(is);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (trimmed.length < REASON_MIN) return;
    busy(true);
    setError('');
    try {
      await onConfirm(trimmed);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : failure);
    } finally {
      busy(false);
    }
  };

  return (
    <form id={id} onSubmit={(event) => void submit(event)} className="space-y-3 border-t border-slate-100 pt-3">
      <label htmlFor={reasonId} className="block text-sm font-bold text-slate-800">
        Reason the owner will see<span className="sr-only">{`, ${what.toLowerCase()}`}</span>
      </label>
      <textarea
        id={reasonId}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        minLength={REASON_MIN}
        maxLength={REASON_MAX}
        required
        autoFocus
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        className="w-full min-h-20 rounded-xl border border-slate-300 px-3 py-2 text-sm"
      />
      <p id={hintId} className="text-xs text-slate-600">
        {REASON_MIN} to {REASON_MAX} characters. {what} leaves the listing at once.
      </p>
      {error && (
        <p id={errorId} role="alert" className="text-sm font-bold text-rose-800">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          isLoading={isBusy}
          disabled={trimmed.length < REASON_MIN}
          aria-describedby={trimmed.length < REASON_MIN ? hintId : undefined}
          className="font-black bg-rose-700 text-white hover:bg-rose-800"
        >
          Confirm removal
        </Button>
        <Button variant="ghost" disabled={isBusy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
