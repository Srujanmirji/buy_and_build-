import { useEffect, useState } from 'react';
import type {
  AdminProduct,
  AdminProductGroup,
  Category,
  ProductGroupSuggestion,
  SaveProductGroupRequest,
} from '@buybuild/contracts/types';
import {
  dismissProductGroupSuggestion,
  fetchAdminCategories,
  fetchAdminProducts,
  fetchProductGroups,
  fetchProductGroupSuggestions,
  saveProductGroup,
} from '../admin.api';
import { ICON_TIP } from '../../../shared/lib/icon-tip';

/** One option row in the form: the product, and its value for each option name. */
interface OptionRow {
  skuId: string;
  skuCode: string;
  name: string;
  values: Record<string, string>;
}

interface Draft {
  id?: string;
  /** Set when the form was opened from a suggestion: saving approves it. */
  suggestionId?: string;
  name: string;
  category: string;
  brand: string;
  optionNames: string[];
  isActive: boolean;
  options: OptionRow[];
}

const BLANK: Draft = { name: '', category: '', brand: '', optionNames: ['Size'], isActive: true, options: [] };

/** A suggestion opened for review, ready to change and approve. */
const fromSuggestion = (suggestion: ProductGroupSuggestion): Draft => ({
  suggestionId: suggestion.id,
  name: suggestion.name,
  category: suggestion.category,
  brand: suggestion.brand,
  optionNames: suggestion.optionNames,
  isActive: true,
  options: suggestion.options.map((option) => ({
    skuId: option.skuId,
    skuCode: option.skuCode,
    name: option.name,
    values: option.values,
  })),
});

const toDraft = (group: AdminProductGroup): Draft => ({
  id: group.id,
  name: group.name,
  category: group.category,
  brand: group.brand,
  optionNames: group.optionNames,
  isActive: group.isActive,
  options: group.options.map((option) => ({
    skuId: option.skuId,
    skuCode: option.skuCode,
    name: option.name,
    values: option.values,
  })),
});

/**
 * Products with options: one name buyers pick from (JSW Neosteel TMT Fe 550D)
 * and its options (8 mm, 10 mm…). Each option is a product that already
 * exists, so its code, specifications, GST and every seller's price stay as
 * they are; this screen only says which products are options of which, and
 * what each one's size, grade or pack is.
 */
export function ProductGroupsView() {
  const [groups, setGroups] = useState<AdminProductGroup[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  // Suggestions load on their own: a failure there does not hide the groups.
  const [suggestions, setSuggestions] = useState<ProductGroupSuggestion[] | null>(null);
  const [suggestionsError, setSuggestionsError] = useState('');
  const [suggestionsAttempt, setSuggestionsAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    setSuggestionsError('');
    fetchProductGroupSuggestions()
      .then((found) => isCurrent && setSuggestions(found))
      .catch((cause: unknown) => {
        if (isCurrent) setSuggestionsError(cause instanceof Error ? cause.message : 'Could not load the suggestions.');
      });
    return () => {
      isCurrent = false;
    };
  }, [suggestionsAttempt]);

  useEffect(() => {
    const id = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(id);
  }, [search]);

  useEffect(() => {
    let isCurrent = true;
    setIsLoading(true);
    Promise.all([fetchProductGroups(query), fetchAdminCategories()])
      .then(([found, cats]) => {
        if (!isCurrent) return;
        setGroups(found);
        setCategories(cats);
        setError('');
      })
      .catch((cause: unknown) => {
        if (isCurrent) setError(cause instanceof Error ? cause.message : 'Could not load products with options.');
      })
      .finally(() => isCurrent && setIsLoading(false));
    return () => {
      isCurrent = false;
    };
  }, [query, attempt]);

  const onSaved = (saved: AdminProductGroup) => {
    // Approved from a suggestion: it leaves the list waiting for review.
    const approved = editing?.suggestionId;
    if (approved) setSuggestions((current) => current?.filter((each) => each.id !== approved) ?? current);
    setGroups((current) =>
      current.some((group) => group.id === saved.id)
        ? current.map((group) => (group.id === saved.id ? saved : group))
        : [saved, ...current],
    );
    setEditing(null);
  };

  return (
    <section className="space-y-4" data-testid="product-groups-view">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl font-extrabold">Products with options</h2>
          <p className="text-sm text-on-surface-variant">
            Put the sizes, grades or packs of one product together, so buyers pick an option on one page and
            sellers price each option.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing({ ...BLANK, category: categories[0]?.slug ?? '' })}
          disabled={isLoading && categories.length === 0}
          className="rounded-xl bg-on-surface px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
        >
          + Add a product with options
        </button>
      </div>

      <SuggestionsPanel
        suggestions={suggestions}
        error={suggestionsError}
        onRetry={() => setSuggestionsAttempt((n) => n + 1)}
        onReview={(suggestion) => setEditing(fromSuggestion(suggestion))}
        onDismissed={(id) => setSuggestions((current) => current?.filter((each) => each.id !== id) ?? current)}
      />

      {editing && (
        <GroupForm
          key={editing.id ?? editing.suggestionId ?? 'new'}
          value={editing}
          categories={categories}
          onCancel={() => setEditing(null)}
          onSaved={onSaved}
        />
      )}

      <input
        type="search"
        aria-label="Search products with options"
        placeholder="Search by name"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        className="w-full max-w-md rounded-lg border border-outline px-3 py-2 text-sm"
      />

      {error !== '' ? (
        <div role="alert" className="flex items-center justify-between rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
          <span>{error}</span>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="font-bold underline">
            Try again
          </button>
        </div>
      ) : isLoading ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading products with options">
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-16 animate-pulse rounded-xl bg-surface-container" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <p data-testid="product-groups-empty" className="rounded-xl border border-dashed border-outline p-6 text-sm text-on-surface-variant">
          {query
            ? `No product with options matches "${query}".`
            : 'None yet. Add one to put the sizes or grades of a product together.'}
        </p>
      ) : (
        <ul className="divide-y divide-outline rounded-2xl border border-outline">
          {groups.map((group) => (
            <li key={group.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-bold">
                  {group.name}
                  {group.isActive ? '' : ' (retired)'}
                </p>
                <p className="text-xs text-on-surface-variant">
                  {group.categoryName} · {group.brand} · {group.optionNames.join(', ')} · {group.options.length}{' '}
                  {group.options.length === 1 ? 'option' : 'options'}
                </p>
                <p className="mt-1 text-xs">
                  {group.options
                    .map((option) => group.optionNames.map((name) => option.values[name]).join(' / '))
                    .join(' · ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(toDraft(group))}
                className="text-xs font-bold underline"
                aria-label={`Edit ${group.name}`}
              >
                Edit
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function GroupForm({
  value,
  categories,
  onCancel,
  onSaved,
}: {
  value: Draft;
  categories: Category[];
  onCancel: () => void;
  onSaved: (group: AdminProductGroup) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [results, setResults] = useState<AdminProduct[]>([]);
  const [searchError, setSearchError] = useState('');

  const set = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));

  // Finding the products to add as options. Waits for a pause in typing.
  useEffect(() => {
    const q = productSearch.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    let isCurrent = true;
    const id = setTimeout(() => {
      fetchAdminProducts({ q, page: 1, limit: 20 })
        .then((page) => {
          if (!isCurrent) return;
          setResults(page.items);
          setSearchError('');
        })
        .catch((cause: unknown) => {
          if (isCurrent) setSearchError(cause instanceof Error ? cause.message : 'Could not search products.');
        });
    }, 300);
    return () => {
      isCurrent = false;
      clearTimeout(id);
    };
  }, [productSearch]);

  const setOptionName = (index: number, name: string) => {
    const old = draft.optionNames[index] ?? '';
    set({
      optionNames: draft.optionNames.map((each, i) => (i === index ? name : each)),
      // A renamed option keeps the values already typed under it.
      options: draft.options.map((option) => {
        const values = { ...option.values };
        if (old in values) {
          values[name] = values[old] ?? '';
          if (old !== name) delete values[old];
        }
        return { ...option, values };
      }),
    });
  };

  const addProduct = (product: AdminProduct) => {
    if (draft.options.some((option) => option.skuId === product.id)) return;
    set({
      options: [...draft.options, { skuId: product.id, skuCode: product.skuCode, name: product.name, values: {} }],
    });
    // The first product added names the whole thing, when nothing is typed yet.
    if (draft.name.trim() === '') set({ name: product.name, brand: product.brand, category: product.category });
  };

  const setValue = (skuId: string, name: string, text: string) =>
    set({
      options: draft.options.map((option) =>
        option.skuId === skuId ? { ...option, values: { ...option.values, [name]: text } } : option,
      ),
    });

  const submit = async () => {
    const optionNames = draft.optionNames.map((name) => name.trim()).filter((name) => name !== '');
    const body: SaveProductGroupRequest = {
      ...(draft.id ? { id: draft.id } : {}),
      ...(draft.suggestionId ? { suggestionId: draft.suggestionId } : {}),
      name: draft.name,
      category: draft.category,
      brand: draft.brand,
      optionNames,
      isActive: draft.isActive,
      options: draft.options.map((option) => ({
        skuId: option.skuId,
        values: Object.fromEntries(optionNames.map((name) => [name, option.values[name] ?? ''])),
      })),
    };

    setIsSaving(true);
    setError('');
    try {
      onSaved(await saveProductGroup(body));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the product with options.');
    } finally {
      setIsSaving(false);
    }
  };

  const optionNames = draft.optionNames;

  return (
    <form
      data-testid="product-group-form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="space-y-4 rounded-2xl border border-outline p-4"
    >
      {error !== '' && (
        <p role="alert" className="text-sm font-bold text-rose-700">
          {error}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm sm:col-span-3">
          <span className="block text-xs font-bold uppercase text-on-surface-variant">Name buyers see</span>
          <input
            aria-label="Name"
            value={draft.name}
            onChange={(e) => set({ name: e.target.value })}
            placeholder="JSW Neosteel TMT Fe 550D"
            className="w-full rounded-lg border border-outline px-2 py-1"
          />
        </label>
        <label className="block text-sm">
          <span className="block text-xs font-bold uppercase text-on-surface-variant">Category</span>
          <select
            aria-label="Category"
            value={draft.category}
            onChange={(e) => set({ category: e.target.value })}
            className="w-full rounded-lg border border-outline px-2 py-1"
          >
            {categories.map((category) => (
              <option key={category.slug} value={category.slug}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="block text-xs font-bold uppercase text-on-surface-variant">Brand</span>
          <input
            aria-label="Brand"
            value={draft.brand}
            onChange={(e) => set({ brand: e.target.value })}
            className="w-full rounded-lg border border-outline px-2 py-1"
          />
        </label>
        <label className="flex items-end gap-2 text-sm">
          <input type="checkbox" checked={draft.isActive} onChange={(e) => set({ isActive: e.target.checked })} />
          Shown to buyers
        </label>
      </div>

      <fieldset className="space-y-2 text-sm">
        <legend className="block text-xs font-bold uppercase text-on-surface-variant">
          Options buyers choose (up to 3)
        </legend>
        <div className="flex flex-wrap items-center gap-2">
          {optionNames.map((name, index) => (
            <span key={index} className="flex items-center gap-1">
              <input
                aria-label={`Option ${index + 1} name`}
                value={name}
                onChange={(e) => setOptionName(index, e.target.value)}
                placeholder={['Diameter', 'Grade', 'Pack'][index]}
                maxLength={40}
                className="w-32 rounded-lg border border-outline px-2 py-1"
              />
              {optionNames.length > 1 && (
                <button
                  type="button"
                  onClick={() => set({ optionNames: optionNames.filter((_, i) => i !== index) })}
                  aria-label={`Remove option ${index + 1}`}
                  data-tip={`Remove option ${index + 1}`}
                  className={`relative text-xs font-bold text-rose-700 ${ICON_TIP}`}
                >
                  ×
                </button>
              )}
            </span>
          ))}
          {optionNames.length < 3 && (
            <button
              type="button"
              onClick={() => set({ optionNames: [...optionNames, ''] })}
              className="text-xs font-bold underline"
            >
              + Add an option
            </button>
          )}
        </div>
      </fieldset>

      <fieldset className="space-y-2 text-sm" data-testid="group-options">
        <legend className="block text-xs font-bold uppercase text-on-surface-variant">
          Its options ({draft.options.length})
        </legend>
        {draft.options.length === 0 ? (
          <p className="text-xs text-on-surface-variant">
            None yet. Search below for the products that are its sizes or grades, and add each one.
          </p>
        ) : (
          <table className="w-full text-left">
            <thead className="text-xs text-on-surface-variant">
              <tr>
                <th className="py-1 font-bold">Product</th>
                {optionNames.map((name, index) => (
                  <th key={index} className="py-1 font-bold">
                    {name || `Option ${index + 1}`}
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {draft.options.map((option) => (
                <tr key={option.skuId}>
                  <td className="py-1 pr-2">
                    <span className="block font-semibold">{option.name}</span>
                    <span className="text-xs text-on-surface-variant">{option.skuCode}</span>
                  </td>
                  {optionNames.map((name, index) => (
                    <td key={index} className="py-1 pr-2">
                      <input
                        aria-label={`${name || `Option ${index + 1}`} for ${option.skuCode}`}
                        value={option.values[name] ?? ''}
                        onChange={(e) => setValue(option.skuId, name, e.target.value)}
                        maxLength={60}
                        className="w-28 rounded-lg border border-outline px-2 py-1"
                      />
                    </td>
                  ))}
                  <td className="py-1">
                    <button
                      type="button"
                      onClick={() => set({ options: draft.options.filter((each) => each.skuId !== option.skuId) })}
                      aria-label={`Remove ${option.skuCode}`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center text-xs font-bold text-rose-700"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <input
          type="search"
          aria-label="Find a product to add as an option"
          placeholder="Find a product by name or code, e.g. JSW TMT"
          value={productSearch}
          onChange={(e) => setProductSearch(e.target.value)}
          className="w-full rounded-lg border border-outline px-2 py-1"
        />
        {searchError !== '' && (
          <p role="alert" className="text-xs font-bold text-rose-700">
            {searchError}
          </p>
        )}
        {results.length > 0 && (
          <ul className="max-h-56 divide-y divide-outline overflow-y-auto rounded-lg border border-outline">
            {results.map((product) => {
              const isAdded = draft.options.some((option) => option.skuId === product.id);
              return (
                <li key={product.id} className="flex items-center justify-between gap-2 px-2 py-1">
                  <span>
                    <span className="font-semibold">{product.name}</span>{' '}
                    <span className="text-xs text-on-surface-variant">{product.skuCode}</span>
                  </span>
                  <button
                    type="button"
                    disabled={isAdded}
                    onClick={() => addProduct(product)}
                    aria-label={isAdded ? `${product.skuCode} added` : `Add ${product.skuCode}`}
                    className="text-xs font-bold underline disabled:no-underline disabled:opacity-50"
                  >
                    {isAdded ? 'Added' : 'Add'}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={isSaving}
          className="rounded-xl bg-on-surface px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
        >
          {isSaving ? 'Saving…' : draft.suggestionId ? 'Approve' : 'Save'}
        </button>
        <button type="button" onClick={onCancel} className="px-4 py-2 text-sm font-bold">
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * What the suggestion script found (scripts/suggest-product-groups.ts),
 * waiting for someone to check. Review opens it in the form to change and
 * approve; Dismiss says no, and it is never suggested again.
 */
function SuggestionsPanel({
  suggestions,
  error,
  onRetry,
  onReview,
  onDismissed,
}: {
  suggestions: ProductGroupSuggestion[] | null;
  error: string;
  onRetry: () => void;
  onReview: (suggestion: ProductGroupSuggestion) => void;
  onDismissed: (id: string) => void;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [dismissError, setDismissError] = useState('');

  const dismiss = async (id: string) => {
    setDismissError('');
    try {
      await dismissProductGroupSuggestion(id);
      setConfirming(null);
      onDismissed(id);
    } catch (cause) {
      setDismissError(cause instanceof Error ? cause.message : 'Could not dismiss the suggestion.');
    }
  };

  return (
    <section
      aria-labelledby="suggestions-heading"
      className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-4"
      data-testid="group-suggestions"
    >
      <div>
        <h3 id="suggestions-heading" className="font-heading text-base font-extrabold">
          Suggested for review{suggestions && suggestions.length > 0 ? ` (${suggestions.length})` : ''}
        </h3>
        <p className="text-xs text-on-surface-variant">
          Products whose names look like sizes or grades of one product. Nothing changes until you approve one.
        </p>
      </div>

      {error !== '' ? (
        <div role="alert" className="flex items-center justify-between rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
          <span>{error}</span>
          <button type="button" onClick={onRetry} className="font-bold underline">
            Try again
          </button>
        </div>
      ) : suggestions === null ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading suggestions">
          {[0, 1].map((key) => (
            <div key={key} className="h-14 animate-pulse rounded-xl bg-white" />
          ))}
        </div>
      ) : suggestions.length === 0 ? (
        <p className="text-sm text-on-surface-variant" data-testid="group-suggestions-empty">
          Nothing waiting. New suggestions appear here when the catalogue script is run.
        </p>
      ) : (
        <ul className="divide-y divide-amber-200 rounded-xl border border-amber-200 bg-white">
          {dismissError !== '' && (
            <li role="alert" className="p-3 text-sm font-bold text-rose-700">
              {dismissError}
            </li>
          )}
          {suggestions.map((suggestion) => {
            const grouped = suggestion.options.filter((option) => option.isGrouped);
            return (
              <li key={suggestion.id} className="flex flex-wrap items-start justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-bold">{suggestion.name}</p>
                  <p className="text-xs text-on-surface-variant">
                    {suggestion.categoryName} · {suggestion.brand} · {suggestion.optionNames.join(', ')} ·{' '}
                    {suggestion.options.length} options
                  </p>
                  <p className="mt-1 text-xs">
                    {suggestion.options
                      .map((option) => suggestion.optionNames.map((name) => option.values[name]).join(' / '))
                      .join(' · ')}
                  </p>
                  {grouped.length > 0 && (
                    <p className="mt-1 text-xs font-bold text-rose-700">
                      Already an option elsewhere: {grouped.map((option) => option.skuCode).join(', ')}. Remove{' '}
                      {grouped.length === 1 ? 'it' : 'them'} here or there before approving.
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs font-bold">
                  {confirming === suggestion.id ? (
                    <>
                      <span>Dismiss for good?</span>
                      <button type="button" onClick={() => void dismiss(suggestion.id)} className="text-rose-700 underline">
                        Yes, dismiss
                      </button>
                      <button type="button" onClick={() => setConfirming(null)} className="underline">
                        Keep
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onReview(suggestion)}
                        className="rounded-lg bg-on-surface px-3 py-1.5 text-white"
                        aria-label={`Review ${suggestion.name}`}
                      >
                        Review
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirming(suggestion.id)}
                        className="underline"
                        aria-label={`Dismiss ${suggestion.name}`}
                      >
                        Dismiss
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
