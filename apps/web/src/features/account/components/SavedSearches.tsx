import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { SavedSearch } from '@buybuild/contracts/types';
import { deleteSavedSearch, fetchSavedSearches, saveSearch } from '../../../shared/api/saved-searches.api';
import { listingQueryFromParams } from '../../../shared/lib/property-filters';
import { RowsSkeleton } from './RowsSkeleton';

/** How the app labels a search. Its address can hold fewer filters than the alert watches. */
const APP_LABEL = /^(To rent|For sale)( in [^·]+)?( · |$)/;

/**
 * The filters a saved address searches for, so a removed search can be saved
 * again. Null when they cannot be told from the address: saved in the app, or
 * naming no city.
 */
function queryOf({ label, url }: SavedSearch) {
  const params = new URL(url, window.location.origin).searchParams;
  if (APP_LABEL.test(label) || !params.get('city')) return null;
  // Order is not part of a search; an undefined value is not sent.
  return { ...listingQueryFromParams(params, '', new Date()), sort: undefined };
}

/**
 * The buyer's saved searches. Each opens with its filters, and the app tells
 * them when new homes match, at most once a day per search.
 */
export function SavedSearches() {
  const [searches, setSearches] = useState<SavedSearch[] | null>(null);
  const [error, setError] = useState('');

  const [removeError, setRemoveError] = useState('');
  /** The last one removed, while it can still be put back. */
  const [removed, setRemoved] = useState<SavedSearch | null>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // The pressed Remove is gone: the keyboard goes to the way back.
  useEffect(() => undoButton.current?.focus(), [removed]);

  const load = () => {
    setError('');
    fetchSavedSearches()
      .then(setSearches)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Could not load your saved searches.'));
  };
  useEffect(load, []);

  const remove = async (search: SavedSearch) => {
    const canUndo = queryOf(search) !== null;
    const warning = `Remove “${search.label}”? This cannot be undone.`;
    if (!canUndo && !window.confirm(warning)) return;
    setRemoveError('');
    try {
      await deleteSavedSearch(search.id);
      setSearches((current) => current?.filter((item) => item.id !== search.id) ?? null);
      if (canUndo) setRemoved(search);
      else heading.current?.focus();
    } catch (cause: unknown) {
      setRemoveError(cause instanceof Error ? cause.message : 'Could not remove this search.');
    }
  };

  const undo = async (search: SavedSearch) => {
    const { label, url } = search;
    const query = queryOf(search);
    if (!query) return;
    setRemoveError('');
    try {
      const saved = await saveSearch({ label, url, query });
      setSearches((current) => [saved, ...(current ?? []).filter((item) => item.id !== saved.id)]);
      setRemoved(null);
      // The Undo button goes away: the keyboard goes back to the list.
      heading.current?.focus();
    } catch (cause: unknown) {
      setRemoveError(cause instanceof Error ? cause.message : 'Could not save this search again.');
    }
  };

  return (
    <section aria-labelledby="saved-searches-heading" className="space-y-3">
      <h2
        ref={heading}
        tabIndex={-1}
        id="saved-searches-heading"
        className="font-heading font-black text-lg text-on-surface"
      >
        Saved searches
      </h2>
      <p className="text-sm text-on-surface-variant">
        We tell you in <Link to="/account/notifications" className="font-bold text-on-surface underline">Notifications</Link>{' '}
        when new homes match a search, at most once a day. Save a search from any results page.
      </p>

      {removed && (
        <div role="status" className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-bold text-on-surface">Removed {removed.label}.</p>
          <button
            ref={undoButton}
            type="button"
            onClick={() => void undo(removed)}
            className="min-h-11 rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface hover:bg-surface-container-low"
          >
            Undo
          </button>
        </div>
      )}
      {removeError && (
        <p role="alert" className="text-sm font-bold text-error">
          {removeError}
        </p>
      )}
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 py-2">
          <p className="text-sm font-bold text-error">{error}</p>
          <button
            type="button"
            onClick={load}
            className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface hover:bg-surface-container-low"
          >
            Try again
          </button>
        </div>
      )}
      {searches === null && !error && (
        <RowsSkeleton label="Loading your saved searches…" height="4.875rem" className="space-y-2" />
      )}
      {searches?.length === 0 && (
        <div className="rounded-xl border border-outline-variant p-6 text-center">
          <p className="text-sm text-on-surface-variant">No saved searches yet.</p>
          <Link to="/properties/search" className="mt-2 inline-flex min-h-[44px] items-center text-sm font-bold text-primary underline">
            Search properties
          </Link>
        </div>
      )}
      {searches && searches.length > 0 && (
        <ul className="space-y-2">
          {searches.map((search) => (
            <li
              key={search.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline-variant bg-white p-4"
            >
              <Link to={search.url} className="min-h-[44px] content-center font-bold text-on-surface underline-offset-2 hover:underline">
                {search.label}
              </Link>
              <button
                type="button"
                onClick={() => void remove(search)}
                aria-label={`Remove saved search: ${search.label}`}
                className="min-h-[44px] rounded-xl px-3 text-sm font-semibold text-on-surface-variant hover:bg-surface-container-low"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
