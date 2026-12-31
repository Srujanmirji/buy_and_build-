import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminProduct, AdminSubcategory, Category, ProductSpec, SaveProductRequest } from '@buybuild/contracts/types';
import {
  fetchAdminCategories,
  fetchAdminProducts,
  fetchAdminSubcategories,
  saveCategory,
  saveProduct,
  saveSubcategory,
  setGstForProducts,
  type ProductQuery,
} from '../admin.api';
import { pageAt, pageParam, useUrlPatch } from '../../../shared/hooks/use-url-filter';
import { ICON_TIP } from '../../../shared/lib/icon-tip';

const PAGE_SIZE = 50;

/** The placeholder the research import wrote where the source had no brand. */
const UNBRANDED = 'Unbranded';

const BLANK: SaveProductRequest = {
  skuCode: '',
  name: '',
  category: '',
  brand: '',
  specification: '',
  unit: '',
  gstRateBp: 1800,
  imageUrl: null,
  isActive: true,
  specs: [],
  description: '',
  features: [],
  images: [],
  hsnCode: null,
  subcategory: null,
  productType: null,
};

/**
 * The product list, which the platform owns.
 *
 * Nothing wrote to this table before — the twelve seeded materials were
 * inserted by hand and nothing in the codebase could add a thirteenth. Sellers
 * price these products; they cannot create one, so this screen is the only way
 * a product comes to exist at all.
 */
export function ProductsView({ readOnly = false }: { readOnly?: boolean } = {}) {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [needsBrand, setNeedsBrand] = useState(0);
  const [needsGst, setNeedsGst] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  // Loaded on their own: a failure here leaves the products usable.
  const [subcategories, setSubcategories] = useState<AdminSubcategory[]>([]);
  useEffect(() => {
    let isCurrent = true;
    fetchAdminSubcategories()
      .then((found) => isCurrent && setSubcategories(found))
      .catch(() => isCurrent && setSubcategories([]));
    return () => {
      isCurrent = false;
    };
  }, []);
  const [editing, setEditing] = useState<SaveProductRequest | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // What is being asked for. Every change resets to page one, because staying
  // on page nine of a different search shows an empty table and no reason why.
  const [search, setSearch] = useState('');
  const [q, setQ] = useState<string>();
  // Category, status, what needs doing and the page live in the address; the
  // typed search does not.
  const [params, patch] = useUrlPatch();
  const category = params.get('product-category') ?? undefined;
  const status = (['active', 'retired'] as const).find((s) => s === params.get('product-status'));
  const needs = (['brand', 'gst'] as const).find((n) => n === params.get('product-needs'));
  // A new search starts at page 1 at once, not when the address has caught up, so it is asked for once.
  const [searchedAt, setSearchedAt] = useState<URLSearchParams>();
  const pageNumber = searchedAt === params ? 1 : pageAt(params, 'product-page');
  const query = useMemo<ProductQuery>(
    () => ({ page: pageNumber, limit: PAGE_SIZE, q, category, status, needs }),
    [pageNumber, q, category, status, needs],
  );
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  const narrow = (change: Partial<ProductQuery>) => {
    setSelected(new Set());
    if ('q' in change) {
      setQ(change.q);
      setSearchedAt(params);
    }
    const next: Record<string, string | undefined> = { 'product-page': pageParam(change.page ?? 1) };
    if ('category' in change) next['product-category'] = change.category;
    if ('status' in change) next['product-status'] = change.status === 'all' ? undefined : change.status;
    if ('needs' in change) next['product-needs'] = change.needs;
    patch(next);
  };

  const load = useCallback(async () => {
    const page = await fetchAdminProducts(query);
    setProducts(page.items);
    setTotal(page.total);
    setNeedsBrand(page.needsBrandCount);
    setNeedsGst(page.needsGstCount);
  }, [query]);

  useEffect(() => {
    let isCurrent = true;
    setIsLoading(true);

    Promise.all([fetchAdminProducts(query), fetchAdminCategories()])
      .then(([page, cats]) => {
        if (!isCurrent) return;
        setProducts(page.items);
        setTotal(page.total);
        setNeedsBrand(page.needsBrandCount);
        setNeedsGst(page.needsGstCount);
        setCategories(cats);
        setError('');
      })
      .catch((cause: unknown) => {
        if (isCurrent) {
          setError(cause instanceof Error ? cause.message : 'Could not load the catalogue.');
        }
      })
      .finally(() => isCurrent && setIsLoading(false));

    return () => {
      isCurrent = false;
    };
  }, [query]);

  // Typing filters on the server, so it waits for a pause rather than firing a
  // request per keystroke. `narrow` is left out of the deps on purpose: it only
  // calls state setters, so a fresh copy each render changes nothing — but
  // listing it would restart the timer on every render and the search would
  // never fire. Nothing typed, nothing to do: on mount this used to ask for the
  // same page again, and the loading screen it showed took any form just
  // opened with it.
  const searchedFor = query.q ?? '';
  useEffect(() => {
    if (search === searchedFor) return;
    const id = setTimeout(() => narrow({ q: search }), 300);
    return () => clearTimeout(id);
    // `params` too, so a filter picked while the timer runs is not written over.
  }, [search, searchedFor, params]);

  const onSaved = (saved: AdminProduct) => {
    setProducts((current) => current.map((p) => (p.id === saved.id ? saved : p)));
    setEditing(null);
    void load();
  };

  const lastPage = Math.max(1, Math.ceil(total / (query.limit ?? PAGE_SIZE)));
  const currentPage = query.page ?? 1;

  // A page kept in the address can be past the end by now: go to the last one.
  useEffect(() => {
    if (!isLoading && products.length === 0 && total > 0 && currentPage > lastPage) {
      patch({ 'product-page': pageParam(lastPage) });
    }
  }, [isLoading, products.length, total, currentPage, lastPage]);

  if (isLoading) return <p className="text-sm text-on-surface-variant">Loading the catalogue…</p>;

  return (
    <div className="space-y-6" data-testid="products-view">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-on-surface">Products</h2>
          <p className="text-sm text-on-surface-variant">
            Sellers set a price against these. They cannot add one of their own.
          </p>
        </div>
        {!readOnly ? (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setEditing({ ...BLANK, category: categories[0]?.slug ?? '' })}
              disabled={categories.length === 0}
              // No categories because nothing loaded is not the same as having none.
              aria-describedby={
                categories.length > 0 ? undefined : error === '' ? 'add-product-why' : 'products-error'
              }
              className="min-h-11 rounded-xl bg-on-surface px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
            >
              Add a product
            </button>
            {categories.length === 0 && error === '' && (
              <p id="add-product-why" role="status" className="text-sm font-bold text-amber-800">
                Add a category first — every product belongs to one.
              </p>
            )}
          </div>
        ) : (
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
            Read-only GST view
          </span>
        )}
      </div>

      {error !== '' && (
        <p id="products-error" role="alert" className="text-sm font-bold text-rose-700">
          {error}
        </p>
      )}

      {!readOnly && (
        <CategoryManager
          categories={categories}
          onSaved={(saved) =>
            setCategories((current) => [
              ...current.filter((c) => c.slug !== saved.slug),
              saved,
            ].sort((a, b) => a.sortOrder - b.sortOrder))
          }
        />
      )}

      {!readOnly && categories.length > 0 && (
        <SubcategoryManager
          categories={categories}
          subcategories={subcategories}
          onSaved={(saved) =>
            setSubcategories((current) => [...current.filter((each) => each.slug !== saved.slug), saved])
          }
        />
      )}

      {editing !== null && (
        <ProductForm
          value={editing}
          categories={categories}
          subcategories={subcategories}
          onCancel={() => setEditing(null)}
          onSaved={onSaved}
        />
      )}

      <Filters
        search={search}
        onSearch={setSearch}
        query={query}
        onNarrow={narrow}
        categories={categories}
        needsBrand={needsBrand}
        needsGst={needsGst}
      />

      {!readOnly && selected.size > 0 && (
        <BulkGst
          count={selected.size}
          onApply={async (gstRateBp) => {
            await setGstForProducts({ gstRateBp, ids: [...selected] });
            setSelected(new Set());
            await load();
          }}
          onCancel={() => setSelected(new Set())}
        />
      )}

      <ProductTable
        products={products}
        readOnly={readOnly}
        onEdit={setEditing}
        selected={selected}
        onToggle={(id) =>
          setSelected((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          })
        }
        onToggleAll={() =>
          setSelected((current) =>
            current.size === products.length ? new Set() : new Set(products.map((p) => p.id)),
          )
        }
      />

      <Paging
        page={currentPage}
        lastPage={lastPage}
        total={total}
        showing={products.length}
        onPage={(page) => narrow({ page })}
      />
    </div>
  );
}

/**
 * What to look at, out of six hundred.
 *
 * The two counts on the right are the ones that matter: they are the work
 * nobody has done yet, counted across the whole catalogue rather than this
 * page, so they say how much is left rather than how much is visible.
 */
function Filters({
  search,
  onSearch,
  query,
  onNarrow,
  categories,
  needsBrand,
  needsGst,
}: {
  search: string;
  onSearch: (value: string) => void;
  query: ProductQuery;
  onNarrow: (change: Partial<ProductQuery>) => void;
  categories: Category[];
  needsBrand: number;
  needsGst: number;
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-outline-variant p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex-1 min-w-[220px] text-xs font-bold text-on-surface-variant">
          Search
          <input
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Name, brand or code"
            className="mt-1 w-full min-h-11 rounded-xl border border-outline-variant px-3 py-2 text-sm font-normal text-on-surface"
          />
        </label>

        <label className="text-xs font-bold text-on-surface-variant">
          Category
          <select
            value={query.category ?? ''}
            onChange={(e) => onNarrow({ category: e.target.value })}
            className="mt-1 block min-h-11 rounded-xl border border-outline-variant px-3 py-2 text-sm font-normal text-on-surface"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs font-bold text-on-surface-variant">
          Status
          <select
            value={query.status ?? 'all'}
            onChange={(e) => onNarrow({ status: e.target.value as ProductQuery['status'] })}
            className="mt-1 block min-h-11 rounded-xl border border-outline-variant px-3 py-2 text-sm font-normal text-on-surface"
          >
            <option value="all">Live and retired</option>
            <option value="active">Live only</option>
            <option value="retired">Retired only</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-on-surface-variant">Needs attention:</span>
        <AttentionChip
          label="No brand"
          count={needsBrand}
          isOn={query.needs === 'brand'}
          onClick={() => onNarrow({ needs: query.needs === 'brand' ? undefined : 'brand' })}
        />
        <AttentionChip
          label="Unconfirmed 18% GST"
          count={needsGst}
          isOn={query.needs === 'gst'}
          onClick={() => onNarrow({ needs: query.needs === 'gst' ? undefined : 'gst' })}
        />
      </div>
    </div>
  );
}

function AttentionChip({
  label,
  count,
  isOn,
  onClick,
}: {
  label: string;
  count: number;
  isOn: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isOn}
      className={`min-h-11 rounded-full border px-3 py-1 text-xs font-bold ${
        isOn
          ? 'border-on-surface bg-on-surface text-white'
          : 'border-outline-variant text-on-surface-variant hover:bg-surface-variant'
      }`}
    >
      {label} · {count}
    </button>
  );
}

/**
 * One GST rate across everything ticked.
 *
 * Five hundred products sit on a default nobody confirmed. Correcting those one
 * at a time is a job that never finishes, and the rate is wrong on the day a
 * seller prices one.
 */
function BulkGst({
  count,
  onApply,
  onCancel,
}: {
  count: number;
  onApply: (gstRateBp: number) => Promise<void>;
  onCancel: () => void;
}) {
  const [percent, setPercent] = useState('18');
  const [isSaving, setIsSaving] = useState(false);
  const [failure, setFailure] = useState('');

  const rate = Number(percent);
  const isValid = Number.isFinite(rate) && rate >= 0 && rate <= 100;

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-on-surface bg-surface-variant p-4">
      <p className="text-sm font-bold text-on-surface">
        {count} {count === 1 ? 'product' : 'products'} selected
      </p>

      <label className="text-xs font-bold text-on-surface-variant">
        Set GST to
        <div className="mt-1 flex items-center gap-1">
          <input
            type="number"
            min={0}
            max={100}
            step="0.01"
            value={percent}
            onChange={(e) => setPercent(e.target.value)}
            className="w-24 min-h-11 rounded-xl border border-outline-variant px-3 py-2 text-sm font-normal text-on-surface"
          />
          <span className="text-sm font-bold text-on-surface">%</span>
        </div>
      </label>

      <button
        type="button"
        disabled={!isValid || isSaving}
        aria-describedby={isValid ? undefined : 'bulk-gst-why'}
        onClick={() => {
          setIsSaving(true);
          setFailure('');
          // Percent to basis points, the way the single-product form does it,
          // so 28 means 28% and never 0.28%.
          onApply(Math.round(rate * 100))
            .catch((cause: unknown) =>
              setFailure(cause instanceof Error ? cause.message : 'Could not change the rate.'),
            )
            .finally(() => setIsSaving(false));
        }}
        className="min-h-11 rounded-xl bg-on-surface px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
      >
        {isSaving ? 'Applying…' : `Apply to ${count}`}
      </button>

      <button
        type="button"
        onClick={onCancel}
        className="min-h-11 rounded-xl border border-outline-variant px-4 py-2 text-sm font-bold text-on-surface"
      >
        Clear selection
      </button>
      {!isValid && (
        <p id="bulk-gst-why" className="text-xs font-medium text-on-surface-variant">
          Enter a rate from 0 to 100.
        </p>
      )}

      {failure !== '' && (
        <p role="alert" className="w-full text-sm font-bold text-rose-700">
          {failure}
        </p>
      )}
    </div>
  );
}

function Paging({
  page,
  lastPage,
  total,
  showing,
  onPage,
}: {
  page: number;
  lastPage: number;
  total: number;
  showing: number;
  onPage: (page: number) => void;
}) {
  if (total === 0) return null;

  const first = (page - 1) * PAGE_SIZE + 1;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p role="status" className="text-sm text-on-surface-variant">
        {first}–{first + showing - 1} of {total}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className="min-h-11 rounded-xl border border-outline-variant px-3 py-2 text-sm font-bold text-on-surface disabled:opacity-40"
        >
          Previous
        </button>
        <span className="text-sm font-bold text-on-surface-variant">
          Page {page} of {lastPage}
        </span>
        <button
          type="button"
          disabled={page >= lastPage}
          onClick={() => onPage(page + 1)}
          className="min-h-11 rounded-xl border border-outline-variant px-3 py-2 text-sm font-bold text-on-surface disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}

/**
 * The product photo, at the size a person scanning a list needs.
 *
 * No image is the common case, not the error: 601 of the 613 products already
 * on sale have none. So the empty state is a quiet placeholder rather than the
 * browser's broken-image icon, which would read as six hundred faults.
 *
 * `loading="lazy"` matters here — a page of fifty rows against a remote CDN is
 * fifty requests otherwise, for rows nobody has scrolled to. The dimensions are
 * fixed so the row does not jump as each one arrives.
 *
 * alt is empty on purpose: the product name sits in the next cell, and a screen
 * reader announcing it twice per row is noise.
 */
function Thumb({ src }: { src: string | null | undefined }) {
  const [hasFailed, setHasFailed] = useState(false);

  if (src === null || src === undefined || src === '' || hasFailed) {
    return (
      <div
        aria-hidden="true"
        className="flex h-10 w-10 items-center justify-center rounded-lg border border-outline-variant bg-surface-variant text-[9px] font-bold uppercase leading-tight text-on-surface-variant"
      >
        No
        <br />
        img
      </div>
    );
  }

  return (
    <img
      data-testid="product-thumb"
      src={src}
      alt=""
      width={40}
      height={40}
      loading="lazy"
      onError={() => setHasFailed(true)}
      className="h-10 w-10 rounded-lg border border-outline-variant object-cover"
    />
  );
}

function ProductTable({
  products,
  readOnly = false,
  onEdit,
  selected,
  onToggle,
  onToggleAll,
}: {
  products: AdminProduct[];
  readOnly?: boolean;
  onEdit: (product: SaveProductRequest) => void;
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
}) {
  if (products.length === 0) {
    return (
      <p data-testid="products-empty" className="text-sm text-on-surface-variant">
        Nothing matches that. Clear the filters to see the rest.
      </p>
    );
  }

  const allShownSelected = products.every((p) => selected.has(p.id));

  return (
    <div className="overflow-x-auto rounded-2xl border border-outline-variant">
      <table className="w-full text-sm">
        <thead className="bg-surface-variant text-xs uppercase text-on-surface-variant">
          <tr>
            <th className="p-3 text-left">
              <input
                type="checkbox"
                checked={allShownSelected}
                onChange={onToggleAll}
                aria-label={allShownSelected ? 'Clear selection' : 'Select every product on this page'}
              />
            </th>
            <th className="p-3 text-left">
              <span className="sr-only">Image</span>
            </th>
            <th className="p-3 text-left">Code</th>
            <th className="p-3 text-left">Product</th>
            <th className="p-3 text-left">Category</th>
            <th className="p-3 text-left">GST</th>
            <th className="p-3 text-left">Sellers</th>
            <th className="p-3 text-left" />
          </tr>
        </thead>
        <tbody>
          {products.map((product) => (
            <tr
              key={product.id}
              className={`border-t border-outline-variant ${product.isActive ? '' : 'opacity-55 dark:opacity-75'}`}
            >
              <td className="p-3">
                <input
                  type="checkbox"
                  checked={selected.has(product.id)}
                  onChange={() => onToggle(product.id)}
                  aria-label={`Select ${product.name}`}
                />
              </td>
              <td className="p-3">
                <Thumb src={product.imageUrl} />
              </td>
              <td className="p-3 font-mono text-xs">{product.skuCode}</td>
              <td className="p-3">
                <span className="font-bold text-on-surface">{product.name}</span>
                <span className="block text-xs text-on-surface-variant">
                  {product.brand === UNBRANDED ? (
                    <span className="font-bold text-amber-800">Brand missing</span>
                  ) : (
                    product.brand
                  )}{' '}
                  · per {product.unit}
                  {product.isActive ? '' : ' · retired'}
                </span>
              </td>
              <td className="p-3">{product.categoryName}</td>
              <td
                className={`p-3 tabular-nums ${
                  product.gstRateBp === 1800 ? 'font-bold text-amber-800' : ''
                }`}
                title={product.gstRateBp === 1800 ? 'The default rate — nobody has confirmed this one' : undefined}
              >
                {product.gstRateBp / 100}%
              </td>
              <td className="p-3 tabular-nums">{product.offerCount}</td>
              <td className="p-3">
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() =>
                      onEdit({
                        id: product.id,
                        skuCode: product.skuCode,
                        name: product.name,
                        category: product.category,
                        brand: product.brand,
                        specification: product.specification ?? '',
                        unit: product.unit,
                        gstRateBp: product.gstRateBp,
                        imageUrl: product.imageUrl ?? null,
                        isActive: product.isActive,
                        specs: product.specs ?? [],
                        description: product.description ?? '',
                        features: product.features ?? [],
                        images: product.images ?? [],
                        hsnCode: product.hsnCode ?? null,
                        subcategory: product.subcategory ?? null,
                        productType: product.productType ?? null,
                      })
                    }
                    className="-my-2 inline-flex min-h-11 min-w-11 items-center justify-center text-xs font-bold underline"
                  >
                    Edit
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProductForm({
  value,
  categories,
  subcategories,
  onCancel,
  onSaved,
}: {
  value: SaveProductRequest;
  categories: Category[];
  /** Every sub-category; the form offers the chosen category's own. */
  subcategories: AdminSubcategory[];
  onCancel: () => void;
  onSaved: (product: AdminProduct) => void;
}) {
  const [draft, setDraft] = useState(value);
  // Typed as a percentage and sent as basis points. 2800 in a box labelled GST
  // invites 28, which the API would accept as 0.28% — a real rate, and not the
  // one meant. The same reason the commission field works this way.
  const [gstPercent, setGstPercent] = useState(String(value.gstRateBp / 100));
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const set = (patch: Partial<SaveProductRequest>) => setDraft((d) => ({ ...d, ...patch }));

  const submit = async () => {
    const percent = Number(gstPercent);
    const gstRateBp = Math.round(percent * 100);

    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      setError('GST is a percentage between 0 and 100.');
      return;
    }
    if (Math.abs(percent * 100 - gstRateBp) > 1e-9) {
      setError('Two decimal places at most.');
      return;
    }

    setIsSaving(true);
    setError('');
    try {
      onSaved(await saveProduct({ ...draft, gstRateBp }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the product.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form
      data-testid="product-form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="space-y-3 rounded-2xl border border-outline p-4"
    >
      {error !== '' && (
        <p role="alert" className="text-sm font-bold text-rose-700">
          {error}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Product code" hint="Unique. How you find it later.">
          <input
            aria-label="Product code"
            value={draft.skuCode}
            onChange={(e) => set({ skuCode: e.target.value })}
            className="w-full min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0"
          />
        </Field>

        <Field label="Name">
          <input
            aria-label="Product name"
            value={draft.name}
            onChange={(e) => set({ name: e.target.value })}
            className="w-full min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0"
          />
        </Field>

        <Field label="Category">
          <select
            aria-label="Category"
            value={draft.category}
            // A sub-category of the old category does not fit the new one.
            onChange={(e) => set({ category: e.target.value, subcategory: null, productType: null })}
            className="w-full min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0"
          >
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
                {c.isActive ? '' : ' (retired)'}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Sub-category" hint="Optional. Add them under Sub-categories above.">
          <select
            aria-label="Sub-category"
            value={draft.subcategory ?? ''}
            onChange={(e) => set({ subcategory: e.target.value === '' ? null : e.target.value, productType: null })}
            className="w-full min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0"
          >
            <option value="">None</option>
            {subcategories
              .filter((sub) => !sub.parentSlug && sub.categorySlug === draft.category && (sub.isActive || sub.slug === draft.subcategory))
              .map((sub) => (
                <option key={sub.slug} value={sub.slug}>
                  {sub.name}
                  {sub.isActive ? '' : ' (retired)'}
                </option>
              ))}
          </select>
        </Field>

        {subcategories.some((type) => type.parentSlug && type.parentSlug === draft.subcategory) && (
          <Field label="Type" hint="Optional. Narrower still: OPC 53 Grade in OPC.">
            <select
              aria-label="Type"
              value={draft.productType ?? ''}
              onChange={(e) => set({ productType: e.target.value === '' ? null : e.target.value })}
              className="w-full min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0"
            >
              <option value="">None</option>
              {subcategories
                .filter((type) => type.parentSlug === draft.subcategory && (type.isActive || type.slug === draft.productType))
                .map((type) => (
                  <option key={type.slug} value={type.slug}>
                    {type.name}
                    {type.isActive ? '' : ' (retired)'}
                  </option>
                ))}
            </select>
          </Field>
        )}

        <Field label="Brand">
          <input
            aria-label="Brand"
            value={draft.brand}
            onChange={(e) => set({ brand: e.target.value })}
            className="w-full min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0"
          />
        </Field>

        <Field label="Sold by" hint="bag, kg, sheet, m³">
          <input
            aria-label="Unit"
            value={draft.unit}
            onChange={(e) => set({ unit: e.target.value })}
            className="w-full min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0"
          />
        </Field>

        <Field label="GST %" hint="Type the percentage. Follows the goods, not the seller.">
          <input
            aria-label="GST percent"
            value={gstPercent}
            onChange={(e) => setGstPercent(e.target.value)}
            inputMode="decimal"
            className="w-full min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0"
          />
        </Field>
      </div>

      <Field label="Short specification" hint="One line under the name, e.g. 50 kg bag.">
        <textarea
          aria-label="Specification"
          value={draft.specification ?? ''}
          onChange={(e) => set({ specification: e.target.value })}
          rows={2}
          className="w-full min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0"
        />
      </Field>

      <SpecsEditor specs={draft.specs ?? []} onChange={(specs) => set({ specs })} />

      <Field label="Description" hint="What it is and what it is used for. Shown on the product page.">
        <textarea
          aria-label="Description"
          value={draft.description ?? ''}
          onChange={(e) => set({ description: e.target.value })}
          rows={4}
          maxLength={2000}
          className="w-full min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0"
        />
      </Field>

      {/* One per line: blank lines are dropped when it is saved. */}
      <Field label="Key features" hint="One per line, up to 10. Shown on the product page, e.g. Quick setting.">
        <textarea
          aria-label="Key features"
          value={(draft.features ?? []).join('\n')}
          onChange={(e) => set({ features: e.target.value.split('\n') })}
          rows={4}
          className="w-full min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0"
        />
      </Field>

      <Field label="HSN code" hint="4 to 8 digits, as on a GST invoice. Cement is 2523.">
        <input
          aria-label="HSN code"
          value={draft.hsnCode ?? ''}
          onChange={(e) => set({ hsnCode: e.target.value === '' ? null : e.target.value })}
          inputMode="numeric"
          className="w-full min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0 sm:w-40"
        />
      </Field>

      <Field label="Image address" hint="Must start with https:// — a path only works on the website.">
        <input
          aria-label="Image URL"
          value={draft.imageUrl ?? ''}
          onChange={(e) => set({ imageUrl: e.target.value === '' ? null : e.target.value })}
          placeholder="https://…"
          className="w-full min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0"
        />
      </Field>

      {/* One per line, as key features are: blank lines are dropped when saved. */}
      <Field label="More photos" hint="One https:// address per line, up to 8. Shown after the main photo in the gallery.">
        <textarea
          aria-label="More photos"
          value={(draft.images ?? []).join('\n')}
          onChange={(e) => set({ images: e.target.value.split('\n') })}
          rows={3}
          placeholder="https://…"
          className="w-full min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0"
        />
      </Field>

      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draft.isActive !== false}
          onChange={(e) => set({ isActive: e.target.checked })}
        />
        On sale
        <span className="text-xs text-on-surface-variant">
          — retiring a product takes every seller&apos;s offer on it off sale too
        </span>
      </label>

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={isSaving}
          className="min-h-11 rounded-xl bg-on-surface px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
        >
          {isSaving ? 'Saving…' : 'Save product'}
        </button>
        <button type="button" onClick={onCancel} className="min-h-11 px-4 py-2 text-sm font-bold">
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * The product's labelled specifications, one row each, in the order shown to
 * buyers. A row left completely blank is ignored on save; one with only a
 * label or only a value is refused by the server, with its name.
 */
function SpecsEditor({ specs, onChange }: { specs: ProductSpec[]; onChange: (specs: ProductSpec[]) => void }) {
  const update = (index: number, patch: Partial<ProductSpec>) =>
    onChange(specs.map((spec, i) => (i === index ? { ...spec, ...patch } : spec)));
  const move = (index: number, by: number) => {
    const next = [...specs];
    const [row] = next.splice(index, 1);
    if (row) next.splice(index + by, 0, row);
    onChange(next);
  };

  return (
    <fieldset className="space-y-2 text-sm" data-testid="specs-editor">
      <legend className="block text-xs font-bold uppercase text-on-surface-variant">Specifications</legend>
      {specs.length === 0 && (
        <p className="text-xs text-on-surface-variant">None yet. Add rows like Grade: OPC 53, or Weight: 50 kg.</p>
      )}
      {specs.map((spec, index) => (
        <div key={index} className="flex flex-wrap items-center gap-2">
          <input
            aria-label={`Specification ${index + 1} label`}
            value={spec.label}
            onChange={(e) => update(index, { label: e.target.value })}
            placeholder="Grade"
            maxLength={60}
            className="w-40 min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0"
          />
          <input
            aria-label={`Specification ${index + 1} value`}
            value={spec.value}
            onChange={(e) => update(index, { value: e.target.value })}
            placeholder="OPC 53"
            maxLength={200}
            className="min-w-[160px] flex-1 min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0"
          />
          <button
            type="button"
            disabled={index === 0}
            onClick={() => move(index, -1)}
            aria-label={`Move specification ${index + 1} up`}
            data-tip={`Move specification ${index + 1} up`}
            className={`relative -my-1 inline-flex min-h-11 min-w-11 items-center justify-center px-1 text-xs font-bold disabled:opacity-30 ${ICON_TIP}`}
          >
            ↑
          </button>
          <button
            type="button"
            disabled={index === specs.length - 1}
            onClick={() => move(index, 1)}
            aria-label={`Move specification ${index + 1} down`}
            data-tip={`Move specification ${index + 1} down`}
            className={`relative -my-1 inline-flex min-h-11 min-w-11 items-center justify-center px-1 text-xs font-bold disabled:opacity-30 ${ICON_TIP}`}
          >
            ↓
          </button>
          <button
            type="button"
            onClick={() => onChange(specs.filter((_, i) => i !== index))}
            aria-label={`Remove specification ${index + 1}`}
            className="-my-1 inline-flex min-h-11 min-w-11 items-center justify-center px-1 text-xs font-bold text-rose-700"
          >
            Remove
          </button>
        </div>
      ))}
      {specs.length < 30 && (
        <button
          type="button"
          onClick={() => onChange([...specs, { label: '', value: '' }])}
          className="inline-flex min-h-11 items-center text-xs font-bold underline"
        >
          + Add a specification
        </button>
      )}
    </fieldset>
  );
}

function CategoryManager({
  categories,
  onSaved,
}: {
  categories: Category[];
  onSaved: (category: Category) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  // Derived, never typed: a key is permanent because products are stored
  // against it, so it is generated from the name the first time and then left
  // alone. Renaming changes what people read, not what the data points at.
  const slug = useMemo(
    () => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40),
    [name],
  );

  const add = async () => {
    if (slug.length < 2) {
      setError('A category needs a name.');
      return;
    }
    setError('');
    try {
      onSaved(await saveCategory({ slug, name: name.trim(), sortOrder: categories.length * 10 }));
      setName('');
      setIsOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the category.');
    }
  };

  return (
    <section className="rounded-2xl border border-outline-variant p-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-on-surface">
          Categories{' '}
          <span className="font-normal text-on-surface-variant">({categories.length})</span>
        </h3>
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          className="-my-2 inline-flex min-h-11 min-w-11 items-center justify-center text-xs font-bold underline"
        >
          {isOpen ? 'Close' : 'Add a category'}
        </button>
      </div>

      <p className="text-xs text-on-surface-variant">
        {categories.map((c) => c.name).join(' · ') || 'None yet.'}
      </p>

      {isOpen && (
        <div className="space-y-2 pt-2">
          {error !== '' && (
            <p role="alert" className="text-xs font-bold text-rose-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label="New category name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Tiles & flooring"
              className="min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0 text-sm"
            />
            <button
              type="button"
              onClick={() => void add()}
              className="min-h-11 rounded-lg border border-outline px-3 py-1 text-xs font-bold"
            >
              Add
            </button>
            {slug !== '' && (
              <span className="font-mono text-xs text-on-surface-variant">key: {slug}</span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * Sub-categories, inside the categories (OPC, PPC and White Cement in Cement),
 * and the types inside those (OPC 43 and 53 Grade in OPC). Each with how many
 * products are in it, and a way to add one; a product is put in one from its
 * own form.
 */
function SubcategoryManager({
  categories,
  subcategories,
  onSaved,
}: {
  categories: Category[];
  subcategories: AdminSubcategory[];
  onSaved: (subcategory: AdminSubcategory) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [categorySlug, setCategorySlug] = useState(categories[0]?.slug ?? '');
  // Empty for a new sub-category; its sub-category for a new type.
  const [parentSlug, setParentSlug] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const shelves = subcategories.filter((sub) => !sub.parentSlug);
  const typesOf = (slug: string) => subcategories.filter((sub) => sub.parentSlug === slug);
  const label = (sub: AdminSubcategory) => `${sub.name} (${sub.productCount ?? 0})${sub.isActive ? '' : ' retired'}`;

  // As for a category: made from the name once, then permanent.
  const slug = useMemo(
    () => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40),
    [name],
  );

  const add = async () => {
    if (slug.length < 2) {
      setError('A sub-category needs a name.');
      return;
    }
    setError('');
    try {
      const siblings = parentSlug === '' ? shelves.filter((sub) => sub.categorySlug === categorySlug) : typesOf(parentSlug);
      onSaved(
        await saveSubcategory({
          slug,
          categorySlug,
          ...(parentSlug === '' ? {} : { parentSlug }),
          name: name.trim(),
          sortOrder: siblings.length * 10,
        }),
      );
      setName('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the sub-category.');
    }
  };

  return (
    <section className="rounded-2xl border border-outline-variant p-4 space-y-2" data-testid="subcategory-manager">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-on-surface">
          Sub-categories{' '}
          <span className="font-normal text-on-surface-variant">
            ({shelves.length}, with {subcategories.length - shelves.length} types inside them)
          </span>
        </h3>
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          className="-my-2 inline-flex min-h-11 min-w-11 items-center justify-center text-xs font-bold underline"
        >
          {isOpen ? 'Close' : 'Add a sub-category or type'}
        </button>
      </div>

      {subcategories.length === 0 ? (
        <p className="text-xs text-on-surface-variant">None yet. Cement, for one, could have OPC, PPC and White Cement.</p>
      ) : (
        <ul className="space-y-1 text-xs text-on-surface-variant">
          {categories
            .filter((category) => subcategories.some((sub) => sub.categorySlug === category.slug))
            .map((category) => (
              <li key={category.slug}>
                <span className="font-bold text-on-surface">{category.name}:</span>{' '}
                {shelves
                  .filter((sub) => sub.categorySlug === category.slug)
                  .map(label)
                  .join(' · ')}
                {subcategories.some((sub) => sub.parentSlug && sub.categorySlug === category.slug) && (
                  <details>
                    <summary className="-my-2 cursor-pointer py-3.5 font-bold">Types</summary>
                    <ul className="ml-4">
                      {shelves
                        .filter((sub) => sub.categorySlug === category.slug && typesOf(sub.slug).length > 0)
                        .map((sub) => (
                          <li key={sub.slug}>
                            <span className="font-bold">{sub.name}:</span> {typesOf(sub.slug).map(label).join(' · ')}
                          </li>
                        ))}
                    </ul>
                  </details>
                )}
              </li>
            ))}
        </ul>
      )}

      {isOpen && (
        <div className="space-y-2 pt-2">
          {error !== '' && (
            <p role="alert" className="text-xs font-bold text-rose-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Category of the new sub-category"
              value={categorySlug}
              onChange={(e) => {
                setCategorySlug(e.target.value);
                setParentSlug('');
              }}
              className="min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0 text-sm"
            >
              {categories.map((category) => (
                <option key={category.slug} value={category.slug}>
                  {category.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Sub-category of the new type"
              value={parentSlug}
              onChange={(e) => setParentSlug(e.target.value)}
              className="min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0 text-sm"
            >
              <option value="">A new sub-category</option>
              {shelves
                .filter((sub) => sub.categorySlug === categorySlug)
                .map((sub) => (
                  <option key={sub.slug} value={sub.slug}>
                    A type in {sub.name}
                  </option>
                ))}
            </select>
            <input
              aria-label="New sub-category name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ordinary Portland Cement (OPC)"
              className="min-h-11 rounded-lg border border-outline px-2 py-1 lg:min-h-0 text-sm"
            />
            <button
              type="button"
              onClick={() => void add()}
              className="min-h-11 rounded-lg border border-outline px-3 py-1 text-xs font-bold"
            >
              Add
            </button>
            {slug !== '' && <span className="font-mono text-xs text-on-surface-variant">key: {slug}</span>}
          </div>
        </div>
      )}
    </section>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm">
      <span className="block text-xs font-bold uppercase text-on-surface-variant">{label}</span>
      {children}
      {hint && <span className="block text-xs text-on-surface-variant">{hint}</span>}
    </label>
  );
}
