import { useEffect, useState } from 'react';
import type { Category, SubcategorySuggestion } from '@buybuild/contracts/types';
import { decideSubcategorySuggestions, fetchAdminCategories, fetchSubcategorySuggestions } from '../admin.api';
import { pageAt, pageParam, useUrlPatch } from '../../../shared/hooks/use-url-filter';

const PAGE_SIZE = 100;

/**
 * The sub-category script's suggestions (scripts/suggest-subcategories.ts):
 * each product, where its name says it belongs, and why. Tick the right ones
 * and approve them together, or dismiss the wrong ones; nothing moves until
 * approved, and a dismissed one is not suggested again.
 */
export function SubcategorySuggestionsView() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [params, patch] = useUrlPatch();
  const category = params.get('sort-category') ?? '';
  const page = pageAt(params, 'sort-page');
  const [items, setItems] = useState<SubcategorySuggestion[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    fetchAdminCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    let isCurrent = true;
    setItems(null);
    setError('');
    fetchSubcategorySuggestions({ category: category || undefined, page, limit: PAGE_SIZE })
      .then((found) => {
        if (!isCurrent) return;
        setItems(found.items);
        setTotal(found.total);
        setTicked(new Set());
        // A page kept in the address can be past the end by now: go to the last one.
        const last = Math.max(1, Math.ceil(found.total / PAGE_SIZE));
        if (found.items.length === 0 && page > last) patch({ 'sort-page': pageParam(last) });
      })
      .catch((cause: unknown) => {
        if (isCurrent) setError(cause instanceof Error ? cause.message : 'Could not load the suggestions.');
      });
    return () => {
      isCurrent = false;
    };
  }, [category, page, attempt]);

  const decide = async (decision: 'approve' | 'dismiss') => {
    if (ticked.size === 0) return;
    setSaving(true);
    setNotice('');
    try {
      const decided = await decideSubcategorySuggestions([...ticked], decision);
      setNotice(`${decided} ${decision === 'approve' ? 'approved' : 'dismissed'}.`);
      setAttempt((n) => n + 1);
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'Could not save the decision.');
    } finally {
      setSaving(false);
    }
  };

  const toggle = (id: string) =>
    setTicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allTicked = items !== null && items.length > 0 && items.every((item) => ticked.has(item.id));
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <section className="space-y-4" data-testid="subcategory-suggestions-view">
      <div>
        <h2 className="font-heading text-xl font-extrabold">Sort products into sub-categories</h2>
        <p className="text-sm text-on-surface-variant">
          Where each product's name says it belongs. Tick the right ones and approve them; nothing moves until you do.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-xs font-bold uppercase text-on-surface-variant">Now in</span>
          <select
            aria-label="Filter by current category"
            value={category}
            onChange={(event) => {
              patch({ 'sort-category': event.target.value, 'sort-page': undefined });
            }}
            className="rounded-lg border border-outline px-2 py-1"
          >
            <option value="">Every category</option>
            {categories.map((each) => (
              <option key={each.slug} value={each.slug}>
                {each.name}
              </option>
            ))}
          </select>
        </label>
        <span className="text-sm text-on-surface-variant">{total} waiting</span>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            disabled={ticked.size === 0 || saving}
            aria-describedby={ticked.size === 0 ? 'suggestions-why' : undefined}
            onClick={() => void decide('approve')}
            className="rounded-xl bg-on-surface px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            Approve {ticked.size > 0 ? ticked.size : ''}
          </button>
          <button
            type="button"
            disabled={ticked.size === 0 || saving}
            aria-describedby={ticked.size === 0 ? 'suggestions-why' : undefined}
            onClick={() => void decide('dismiss')}
            className="rounded-xl border border-outline px-4 py-2 text-sm font-bold disabled:opacity-50"
          >
            Dismiss {ticked.size > 0 ? ticked.size : ''}
          </button>
        </div>
      </div>
      {ticked.size === 0 && Boolean(items?.length) && (
        <p id="suggestions-why" className="text-xs font-medium text-on-surface-variant">
          Tick the suggestions you want to approve or dismiss.
        </p>
      )}

      {notice !== '' && (
        <p role="status" className="text-sm font-bold text-emerald-800">
          {notice}
        </p>
      )}

      {error !== '' ? (
        <div role="alert" className="flex items-center justify-between rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
          <span>{error}</span>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="font-bold underline">
            Try again
          </button>
        </div>
      ) : items === null ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading suggestions">
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="h-10 animate-pulse rounded-lg bg-surface-container" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p data-testid="subcategory-suggestions-empty" className="rounded-xl border border-dashed border-outline p-6 text-sm text-on-surface-variant">
          Nothing waiting. Suggestions appear here when the sub-category script is run.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-outline">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-surface-container-low text-left text-xs font-bold uppercase text-on-surface-variant">
              <tr>
                <th className="p-3">
                  <input
                    type="checkbox"
                    aria-label="Tick every suggestion on this page"
                    checked={allTicked}
                    onChange={() => setTicked(allTicked ? new Set() : new Set(items.map((item) => item.id)))}
                  />
                </th>
                <th className="p-3">Product</th>
                <th className="p-3">Now in</th>
                <th className="p-3">Suggested</th>
                <th className="p-3">Because of</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {items.map((item) => {
                const moves = item.category !== item.currentCategory;
                return (
                  <tr key={item.id}>
                    <td className="p-3">
                      <input
                        type="checkbox"
                        aria-label={`Tick ${item.name}`}
                        checked={ticked.has(item.id)}
                        onChange={() => toggle(item.id)}
                      />
                    </td>
                    <td className="p-3">
                      <span className="block font-bold">{item.name}</span>
                      <span className="font-mono text-xs text-on-surface-variant">{item.skuCode}</span>
                    </td>
                    <td className="p-3 text-on-surface-variant">{item.currentCategoryName}</td>
                    <td className="p-3">
                      {moves && (
                        <span className="mr-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-900">
                          Moves to {item.categoryName}
                        </span>
                      )}
                      <span className="font-bold">{item.subcategoryName}</span>
                    </td>
                    <td className="p-3 text-on-surface-variant">“{item.matched}”</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => patch({ 'sort-page': pageParam(page - 1) })} className="font-bold underline disabled:opacity-40">
            Previous
          </button>
          <span>
            Page {page} of {pages}
          </span>
          <button type="button" disabled={page >= pages} onClick={() => patch({ 'sort-page': pageParam(page + 1) })} className="font-bold underline disabled:opacity-40">
            Next
          </button>
        </div>
      )}
    </section>
  );
}
