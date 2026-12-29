import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { SavedSearch } from '@buybuild/contracts/types';
import { deleteSavedSearch, fetchSavedSearches } from '../../../shared/api/saved-searches.api';
import { RowsSkeleton } from './RowsSkeleton';

/**
 * The buyer's saved searches. Each opens with its filters, and the app tells
 * them when new homes match, at most once a day per search.
 */
export function SavedSearches() {
  const [searches, setSearches] = useState<SavedSearch[] | null>(null);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    fetchSavedSearches()
      .then(setSearches)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Could not load your saved searches.'));
  };
  useEffect(load, []);

  const remove = async (id: string) => {
    try {
      await deleteSavedSearch(id);
      setSearches((current) => current?.filter((search) => search.id !== id) ?? null);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not remove this search.');
    }
  };

  return (
    <section aria-labelledby="saved-searches-heading" className="space-y-3">
      <h2 id="saved-searches-heading" className="font-heading font-black text-lg text-on-surface">
        Saved searches
      </h2>
      <p className="text-sm text-on-surface-variant">
        We tell you in <Link to="/account/notifications" className="font-bold text-on-surface underline">Notifications</Link>{' '}
        when new homes match a search, at most once a day. Save a search from any results page.
      </p>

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
                onClick={() => void remove(search.id)}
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
