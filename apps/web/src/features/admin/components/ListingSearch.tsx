import { type FormEvent, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import type { AdminListing, AdminListingPage } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { formatPhone } from '@buybuild/utils/formatters';
import { takeDownListing } from '../../../shared/api/listings.api';
import { ApiError } from '../../../shared/api/problem';
import { LISTING_STATUS } from '../../../shared/lib/listing-status';
import { type AdminListingFilters, fetchAdminListings } from '../admin.api';

/**
 * Any listing, in any status, found from what a complaint names: its code, the
 * owner's number, or words from the title or the owner's name.
 *
 * The search lives in the URL so a link to it can be passed to whoever handles
 * the complaint next. Each live, paused, sold, hidden or expired listing can be
 * taken down from its row, with the reason its owner will read.
 */
const PAGE_SIZE = 25;
/** The API's furthest page start. */
const MAX_OFFSET = 10_000;

/** The statuses the take-down endpoint accepts. */
const TAKE_DOWN_FROM = new Set(['published', 'paused', 'unavailable', 'under_review', 'expired']);

/**
 * Where an admin needs other words than the owner. "Rejected" covers both a
 * listing refused at review and one taken down, which owners see alike.
 */
const ADMIN_STATUS_LABEL: Record<string, string> = {
  rejected: 'Rejected or taken down',
  draft: 'Draft',
  expired: 'Expired',
};

const statusOf = (status: string) => ({
  label: ADMIN_STATUS_LABEL[status] ?? LISTING_STATUS[status]?.label ?? status,
  style: LISTING_STATUS[status]?.style ?? 'bg-slate-200 text-slate-700',
});

/** Every status a listing is ever in. */
const STATUS_FILTERS = [
  'published',
  'paused',
  'under_review',
  'unavailable',
  'rejected',
  'expired',
  'draft',
  'archived',
];

const FIELD =
  'w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3 text-sm font-semibold text-slate-900 placeholder:text-slate-500';

type Notice = { tone: 'success' | 'error'; text: string };

/** `canTakeDown`: this person's role may, as the server checks again. */
export function ListingSearch({ canTakeDown }: { canTakeDown: boolean }) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  // Typed text can be an owner's number, so it is kept with the history entry and
  // not in the address. A link may still name a listing code with `?q=`.
  const typed = (location.state as { q?: string } | null)?.q;
  const q = typed ?? params.get('q') ?? '';
  const rawStatus = params.get('status') ?? '';
  // A hand-edited or stale link names no status rather than failing every load.
  const status = STATUS_FILTERS.includes(rawStatus) ? rawStatus : '';
  const city = params.get('city') ?? '';
  const rawOffset = Number(params.get('offset') ?? 0);
  const offset = Number.isInteger(rawOffset) && rawOffset > 0 ? Math.min(rawOffset, MAX_OFFSET) : 0;

  const [page, setPage] = useState<AdminListingPage | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<Notice | null>(null);
  const resultsRef = useRef<HTMLHeadingElement>(null);
  const shouldFocusResults = useRef(false);

  // A notice belongs to the search it was given on, including on Back.
  useEffect(() => setNotice(null), [q, status, city, offset]);

  useEffect(() => {
    let isCurrent = true;
    setPage(null);
    setError('');

    const filters: AdminListingFilters = { offset, limit: PAGE_SIZE };
    if (q) filters.q = q;
    if (status) filters.status = status;
    if (city) filters.city = city;

    fetchAdminListings(filters)
      .then((found) => {
        if (isCurrent) setPage(found);
      })
      .catch((cause: unknown) => {
        if (isCurrent)
          setError(cause instanceof Error ? cause.message : 'Could not load listings.');
      });

    return () => {
      isCurrent = false;
    };
  }, [q, status, city, offset, attempt]);

  // After Next or Previous, start reading the new page from its top. A layout
  // effect, so it has always run for the page on screen before the next click:
  // a passive one could still be pending when Next is pressed, and would then
  // spend the focus request on the page being left, not the one arriving.
  useLayoutEffect(() => {
    if (page && shouldFocusResults.current) {
      shouldFocusResults.current = false;
      resultsRef.current?.focus();
    }
  }, [page]);

  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const name of ['status', 'city']) {
          const value = String(form.get(name) ?? '').trim();
          if (value) next.set(name, value);
          else next.delete(name);
        }
        next.delete('q');
        next.delete('offset');
        return next;
      },
      { state: { q: String(form.get('q') ?? '').trim() } },
    );
  };

  const goTo = (nextOffset: number) => {
    shouldFocusResults.current = true;
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextOffset > 0) next.set('offset', String(nextOffset));
        else next.delete('offset');
        return next;
      },
      { state: location.state },
    );
  };

  const markTakenDown = (listing: AdminListing, reason: string) => {
    setPage(
      (prev) =>
        prev && {
          ...prev,
          items: prev.items.map((item) =>
            item.id === listing.id
              ? { ...item, status: 'rejected', reviewerFeedback: reason }
              : item,
          ),
        },
    );
    setNotice({
      tone: 'success',
      text: `${listing.listingCode} taken down. The owner has been told why.`,
    });
  };

  // Someone else changed it first: say so, and show what it is now.
  const markRefused = (listing: AdminListing, message: string) => {
    setNotice({ tone: 'error', text: `${listing.listingCode}: ${message}` });
    setAttempt((count) => count + 1);
  };

  const shownTo = page ? offset + page.items.length : 0;

  return (
    <div className="space-y-6" data-testid="listing-search">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
          Find a listing
        </h2>
        <p className="text-sm text-slate-600 font-medium mt-1">
          Every listing in any status, by its code, the owner&rsquo;s number, or words from the
          title or the owner&rsquo;s name.
        </p>
        {!canTakeDown && (
          <p className="text-sm text-slate-600 font-medium mt-1">
            Only a moderator can take a listing down.
          </p>
        )}
      </div>

      {/* Keyed on the search so going back in history refills the form too. */}
      <form
        key={`${params}|${q}`}
        onSubmit={search}
        className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end"
      >
        <label className="block text-xs font-bold text-slate-700">
          Code, owner phone, title or name
          <input
            name="q"
            type="search"
            defaultValue={q}
            maxLength={100}
            placeholder="PROP-2026-… or 98450 12345"
            className={`mt-1 ${FIELD}`}
          />
        </label>
        <label className="block text-xs font-bold text-slate-700">
          Status
          <select name="status" defaultValue={status} className={`mt-1 ${FIELD}`}>
            <option value="">Any status</option>
            {STATUS_FILTERS.map((value) => (
              <option key={value} value={value}>
                {statusOf(value).label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-bold text-slate-700">
          City
          <input
            name="city"
            defaultValue={city}
            maxLength={100}
            placeholder="Hubballi"
            className={`mt-1 ${FIELD}`}
          />
        </label>
        <Button type="submit" className="font-black">
          Search
        </Button>
      </form>

      {notice?.tone === 'success' && (
        <p
          role="status"
          className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-bold"
        >
          {notice.text}
        </p>
      )}
      {notice?.tone === 'error' && (
        <p
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        >
          {notice.text}
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold flex flex-wrap items-center justify-between gap-3"
        >
          {error}
          <Button variant="outline" onClick={() => setAttempt((count) => count + 1)}>
            Try again
          </Button>
        </div>
      )}

      {page === null && !error && <LoadingRows />}

      {page?.items.length === 0 && (
        <div className="py-16 text-center">
          {offset > 0 ? (
            <>
              <p className="text-sm font-bold text-slate-800">Nothing on this page.</p>
              <Button variant="outline" className="mt-3" onClick={() => goTo(0)}>
                Back to the first page
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm font-bold text-slate-800">No listing matches that.</p>
              <p className="text-sm text-slate-600 mt-1">
                Check the code, try the owner&rsquo;s number, or clear the status and city.
              </p>
            </>
          )}
        </div>
      )}

      {page && page.items.length > 0 && (
        <>
          <h3 ref={resultsRef} tabIndex={-1} className="text-sm font-bold text-slate-600">
            Showing {offset + 1}–{shownTo}
          </h3>
          <ul className="space-y-3">
            {page.items.map((listing) => (
              <ListingRow
                key={listing.id}
                listing={listing}
                mayTakeDown={canTakeDown}
                onTakenDown={markTakenDown}
                onRefused={markRefused}
              />
            ))}
          </ul>

          {(offset > 0 || page.hasMore) && (
            <nav aria-label="Pages" className="flex items-center justify-between gap-3">
              {offset > 0 ? (
                <Button variant="outline" onClick={() => goTo(Math.max(0, offset - PAGE_SIZE))}>
                  Previous page
                </Button>
              ) : (
                <span />
              )}
              {page.hasMore && offset + PAGE_SIZE <= MAX_OFFSET && (
                <Button variant="outline" onClick={() => goTo(offset + PAGE_SIZE)}>
                  Next page
                </Button>
              )}
            </nav>
          )}
        </>
      )}
    </div>
  );
}

function LoadingRows() {
  return (
    <div role="status">
      <span className="sr-only">Loading listings…</span>
      <ul className="space-y-3" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <li
            key={index}
            className="h-28 rounded-2xl bg-slate-100 animate-pulse motion-reduce:animate-none"
          />
        ))}
      </ul>
    </div>
  );
}

function ListingRow({
  listing,
  mayTakeDown,
  onTakenDown,
  onRefused,
}: {
  listing: AdminListing;
  mayTakeDown: boolean;
  onTakenDown: (listing: AdminListing, reason: string) => void;
  onRefused: (listing: AdminListing, message: string) => void;
}) {
  const formId = useId();
  const reasonId = useId();
  const hintId = useId();
  const errorId = useId();
  const titleRef = useRef<HTMLParagraphElement>(null);
  // Holds the Take down button; the shared Button takes no ref of its own.
  const toggleRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');
  const shown = statusOf(listing.status);
  const canTakeDown = mayTakeDown && TAKE_DOWN_FROM.has(listing.status);

  const close = () => {
    setIsOpen(false);
    setError('');
    toggleRef.current?.querySelector('button')?.focus();
  };

  const confirm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) return;

    setIsBusy(true);
    setError('');
    try {
      await takeDownListing(listing.id, trimmed);
      setIsOpen(false);
      setReason('');
      onTakenDown(listing, trimmed);
      // The button is gone with the form; keep the reader on this listing.
      titleRef.current?.focus();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not take this listing down.';
      if (cause instanceof ApiError && cause.status === 404) onRefused(listing, message);
      else setError(message);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <li className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-slate-600">
              {listing.listingCode}
            </span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${shown.style}`}>
              {shown.label}
            </span>
          </div>
          <p ref={titleRef} tabIndex={-1} className="font-bold text-slate-900 break-words">
            {listing.title}
          </p>
          <p className="text-sm text-slate-600">
            {listing.localityPublic}, {listing.city} · listed{' '}
            {new Date(listing.createdAt).toLocaleDateString('en-IN')}
          </p>
          <p className="text-sm text-slate-700">
            <span className="font-semibold">{listing.owner.fullName ?? 'Unnamed owner'}</span>
            {' · '}
            <span>{formatPhone(listing.owner.phone)}</span>
          </p>
          {listing.status === 'rejected' && listing.reviewerFeedback && (
            <p className="text-sm text-rose-900">
              Reason given: &ldquo;{listing.reviewerFeedback}&rdquo;
            </p>
          )}
        </div>

        {canTakeDown && (
          <div ref={toggleRef} className="shrink-0">
            <Button
              variant="outline"
              aria-expanded={isOpen}
              aria-controls={formId}
              disabled={isBusy}
              onClick={() => (isOpen ? close() : setIsOpen(true))}
            >
              Take down
            </Button>
          </div>
        )}
      </div>

      {isOpen && (
        <form
          id={formId}
          onSubmit={(event) => void confirm(event)}
          className="space-y-3 border-t border-slate-100 pt-4"
        >
          <label htmlFor={reasonId} className="block text-sm font-bold text-slate-800">
            Reason the owner will see
          </label>
          <textarea
            id={reasonId}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={1000}
            required
            autoFocus
            aria-describedby={error ? `${hintId} ${errorId}` : hintId}
            className="w-full min-h-24 rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <p id={hintId} className="text-xs text-slate-600">
            The listing leaves the site at once and any open reports on it are closed.
          </p>
          {error && (
            <p id={errorId} role="alert" className="text-sm font-bold text-rose-800">
              {error}
            </p>
          )}
          {!reason.trim() && (
            <p id={`${reasonId}-why`} className="text-xs font-medium text-on-surface-variant">
              Write the reason to confirm.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              isLoading={isBusy}
              disabled={!reason.trim()}
              aria-describedby={reason.trim() ? undefined : `${reasonId}-why`}
              className="font-black bg-rose-700 text-white hover:bg-rose-800"
            >
              Confirm take-down
            </Button>
            <Button variant="ghost" disabled={isBusy} onClick={close}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}
