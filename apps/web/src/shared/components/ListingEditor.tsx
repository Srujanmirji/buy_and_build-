import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import type { Listing } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { editListingPath } from '@buybuild/utils/listing-form/post-health';
import { renewalDue } from '../lib/listing-status';
import {
  setListingAvailability,
  renewListing,
  setListingPaused,
  deleteListing,
} from '../api/listings.api';

/**
 * What a poster can do to their own listing after posting it: edit it (in the
 * post form, reopened on the listing), pause, renew, mark it sold or rented,
 * or delete it. Only the quick actions live here; every field is edited in the
 * form, so one place knows the rules for a field.
 */

interface ListingEditorProps {
  listing: Listing;
  onChanged: (listing: Listing) => void;
  /** Called once the listing is deleted for good; offers Delete when given. */
  onDeleted?: () => void;
  /**
   * Lays out the actions beside "Edit details" in place of the default
   * buttons. The editor still owns what they do: saving, the delete
   * confirmation and the messages after.
   */
  actions?: (controls: EditorControls) => ReactNode;
  /** Shown above the actions, with the same controls: the renewal question. */
  prompt?: (controls: EditorControls) => ReactNode;
}

export interface EditorControls {
  /** "Mark as rented", "Mark as sold" or "Put back on the market"; absent when neither applies. */
  availability?: { label: string; change: () => void };
  /** "Pause" or "Resume"; absent when the listing is neither live nor paused by its owner. */
  pause?: { label: string; change: () => void };
  /** "Renew" once expired, "Keep it live" in the last week; absent otherwise. */
  renew?: { label: string; change: () => void };
  /** Asks for confirmation first; absent when the page offers no delete. */
  startDelete?: () => void;
  isBusy: boolean;
}

export function ListingEditor({ listing, onChanged, onDeleted, actions, prompt }: ListingEditorProps) {
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const { pathname } = useLocation();
  const noticeRef = useRef<HTMLParagraphElement>(null);

  // Renewing or marking sold from the prompt removes the button that was
  // pressed; land the reader on what happened rather than the top of the page.
  useEffect(() => {
    if (notice && document.activeElement === document.body) noticeRef.current?.focus();
  }, [notice]);

  const isForSale = listing.purpose === 'sale';
  const isAvailable = listing.status !== 'unavailable';
  // Only live ↔ sold and live ↔ paused are the owner's to change; the API
  // refuses the rest, so nothing else is offered (a listing our team hid stays hidden).
  const canChangeAvailability = listing.status === 'published' || listing.status === 'unavailable';
  const canPause = listing.status === 'published' || listing.status === 'paused';
  // "Sold" and "rented" are the same state; which word applies comes from the
  // listing's purpose, not from a second column.
  const closedWord = isForSale ? 'sold' : 'rented';
  const renewal = renewalDue(listing);

  async function remove() {
    setIsSaving(true);
    setError('');
    try {
      await deleteListing(listing.id);
      onDeleted?.();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not delete this listing.');
      setIsSaving(false);
    }
  }

  async function changePaused(isPaused: boolean) {
    setIsSaving(true);
    setError('');
    try {
      onChanged(await setListingPaused(listing.id, { isPaused }));
      setNotice(
        isPaused
          ? 'Paused. It is out of search and its page is hidden until you resume it.'
          : 'Resumed, and in search again.',
      );
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not change this listing.');
    } finally {
      setIsSaving(false);
    }
  }

  async function renew() {
    setIsSaving(true);
    setError('');
    try {
      onChanged(await renewListing(listing.id));
      setNotice('Renewed. Live for another 60 days.');
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not renew this listing.');
    } finally {
      setIsSaving(false);
    }
  }

  async function changeAvailability(next: boolean) {
    setIsSaving(true);
    setError('');
    try {
      const saved = await setListingAvailability(listing.id, { isAvailable: next });
      onChanged(saved);
      setNotice(
        next
          ? 'Back on the market, and in search again.'
          : `Marked ${closedWord}. It has left search; its page stays up and says so.`,
      );
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not change this listing.');
    } finally {
      setIsSaving(false);
    }
  }

  const controls: EditorControls = {
    availability: canChangeAvailability
      ? {
          label: isAvailable ? `Mark as ${closedWord}` : 'Put back on the market',
          change: () => void changeAvailability(!isAvailable),
        }
      : undefined,
    pause: canPause
      ? {
          label: listing.status === 'paused' ? 'Resume' : 'Pause',
          change: () => void changePaused(listing.status !== 'paused'),
        }
      : undefined,
    renew: renewal
      ? { label: renewal === 'expired' ? 'Renew' : 'Keep it live', change: () => void renew() }
      : undefined,
    startDelete: onDeleted ? () => setIsConfirmingDelete(true) : undefined,
    isBusy: isSaving || isConfirmingDelete,
  };

  return (
    <div className="pt-3 mt-1 border-t border-slate-100 space-y-3">
      {prompt?.(controls)}
      <div className="flex flex-wrap gap-2">
        <Link
          to={editListingPath(listing.id)}
          // The edit form comes back to the list it was opened from.
          state={{ returnTo: pathname }}
          className="inline-flex min-h-[44px] items-center rounded-xl border border-outline-variant px-4 text-xs font-bold text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Edit details
        </Link>
          {actions ? (
            actions(controls)
          ) : (
            <>
              {controls.renew && (
                <Button
                  variant="primary"
                  size="sm"
                  className="text-xs"
                  disabled={isSaving}
                  onClick={controls.renew.change}
                >
                  {controls.renew.label}
                </Button>
              )}
              {canChangeAvailability && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  disabled={isSaving}
                  onClick={() => void changeAvailability(!isAvailable)}
                >
                  {isAvailable ? `Mark as ${closedWord}` : 'Put back on the market'}
                </Button>
              )}
              {onDeleted && !isConfirmingDelete && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs text-rose-800 border-rose-300 hover:bg-rose-50"
                  disabled={isSaving}
                  onClick={() => setIsConfirmingDelete(true)}
                >
                  Delete
                </Button>
              )}
            </>
          )}
        </div>

      {isConfirmingDelete && (
        <div role="alertdialog" aria-labelledby={`delete-${listing.id}-title`} className="rounded-xl border border-rose-200 bg-rose-50 p-3 space-y-2">
          <p id={`delete-${listing.id}-title`} className="text-sm font-bold text-rose-900">
            Delete “{listing.title}” permanently?
          </p>
          <p className="text-xs text-rose-900">
            Its details, photos, video and documents are deleted and cannot be recovered. Buyers who saved it lose it
            too. If it is only rented or sold, mark it instead.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              className="text-xs bg-rose-800 hover:bg-rose-900"
              disabled={isSaving}
              onClick={() => void remove()}
            >
              {isSaving ? 'Deleting…' : 'Delete permanently'}
            </Button>
            <Button variant="ghost" size="sm" className="text-xs" disabled={isSaving} onClick={() => setIsConfirmingDelete(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {notice && (
        <p ref={noticeRef} tabIndex={-1} role="status" className="text-xs font-bold text-emerald-900">
          {notice}
        </p>
      )}

      {error && (
        <p role="alert" className="text-xs font-bold text-rose-900">
          {error}
        </p>
      )}
    </div>
  );
}
