import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import { postDraftPath, startPostAgain, type PostAgainNotice } from '../lib/post-again';

const ACTION =
  'inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-on-surface bg-on-surface px-3.5 text-sm font-bold text-white cursor-pointer hover:bg-on-surface/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:opacity-60';

/**
 * For a listing that was rejected, taken down or archived: a rejected listing
 * cannot be edited, so this starts a new draft from its details and opens the
 * post form on it. Photos are not copied, and the note says so before the click.
 */
export function PostAgainButton({ listing }: { listing: Pick<Listing, 'id' | 'listingCode' | 'title' | 'reviewerFeedback'> }) {
  const navigate = useNavigate();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');
  // A second click before React re-renders must not start a second draft.
  const inFlight = useRef(false);

  const start = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setIsBusy(true);
    setError('');
    try {
      const draftId = await startPostAgain(listing.id);
      const notice: PostAgainNotice = { listingCode: listing.listingCode, reason: listing.reviewerFeedback ?? '' };
      await navigate(postDraftPath(draftId), { state: { postAgain: notice } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start a new listing from this one.');
      inFlight.current = false;
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <button type="button" className={ACTION} disabled={isBusy} onClick={() => void start()}>
        {isBusy ? 'Starting…' : 'Post again with these details'}
        <span className="sr-only">: {listing.title}</span>
      </button>
      <p className="text-xs text-on-surface-variant">
        Starts a new listing with these answers. The photos stay with this one, so add them again.
      </p>
      {error && (
        <p role="alert" className="text-xs font-bold text-rose-900">
          {error}
        </p>
      )}
    </div>
  );
}
