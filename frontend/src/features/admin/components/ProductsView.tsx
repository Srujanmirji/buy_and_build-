import { useEffect, useMemo, useState } from 'react';
import type { AdminProduct, Category, SaveProductRequest } from '@buybuild/contracts/types';
import {
  fetchAdminCategories,
  fetchAdminProducts,
  saveCategory,
  saveProduct,
} from '../admin.client';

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
};

/**
 * The product list, which the platform owns.
 *
 * Nothing wrote to this table before — the twelve seeded materials were
 * inserted by hand and nothing in the codebase could add a thirteenth. Sellers
 * price these products; they cannot create one, so this screen is the only way
 * a product comes to exist at all.
 */
export function ProductsView() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [editing, setEditing] = useState<SaveProductRequest | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isCurrent = true;

    Promise.all([fetchAdminProducts(), fetchAdminCategories()])
      .then(([rows, cats]) => {
        if (!isCurrent) return;
        setProducts(rows);
        setCategories(cats);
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
  }, []);

  const onSaved = (saved: AdminProduct) => {
    setProducts((current) => {
      const without = current.filter((p) => p.id !== saved.id);
      return [...without, saved].sort((a, b) => a.skuCode.localeCompare(b.skuCode));
    });
    setEditing(null);
  };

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
        <button
          type="button"
          onClick={() => setEditing({ ...BLANK, category: categories[0]?.slug ?? '' })}
          disabled={categories.length === 0}
          className="rounded-xl bg-on-surface px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          Add a product
        </button>
      </div>

      {error !== '' && (
        <p role="alert" className="text-sm font-bold text-rose-700">
          {error}
        </p>
      )}

      <CategoryManager
        categories={categories}
        onSaved={(saved) =>
          setCategories((current) => [
            ...current.filter((c) => c.slug !== saved.slug),
            saved,
          ].sort((a, b) => a.sortOrder - b.sortOrder))
        }
      />

      {categories.length === 0 && (
        <p role="status" className="text-sm font-bold text-amber-800">
          Add a category first — every product belongs to one.
        </p>
      )}

      {editing !== null && (
        <ProductForm
          value={editing}
          categories={categories}
          onCancel={() => setEditing(null)}
          onSaved={onSaved}
        />
      )}

      <ProductTable products={products} onEdit={setEditing} />
    </div>
  );
}

function ProductTable({
  products,
  onEdit,
}: {
  products: AdminProduct[];
  onEdit: (product: SaveProductRequest) => void;
}) {
  if (products.length === 0) {
    return (
      <p data-testid="products-empty" className="text-sm text-on-surface-variant">
        No products yet. Add the first one above.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-outline-variant">
      <table className="w-full text-sm">
        <thead className="bg-surface-variant text-xs uppercase text-on-surface-variant">
          <tr>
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
              className={`border-t border-outline-variant ${product.isActive ? '' : 'opacity-55'}`}
            >
              <td className="p-3 font-mono text-xs">{product.skuCode}</td>
              <td className="p-3">
                <span className="font-bold text-on-surface">{product.name}</span>
                <span className="block text-xs text-on-surface-variant">
                  {product.brand} · per {product.unit}
                  {product.isActive ? '' : ' · retired'}
                </span>
              </td>
              <td className="p-3">{product.categoryName}</td>
              <td className="p-3 tabular-nums">{product.gstRateBp / 100}%</td>
              <td className="p-3 tabular-nums">{product.offerCount}</td>
              <td className="p-3">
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
                    })
                  }
                  className="text-xs font-bold underline"
                >
                  Edit
                </button>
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
  onCancel,
  onSaved,
}: {
  value: SaveProductRequest;
  categories: Category[];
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
            className="w-full rounded-lg border border-outline px-2 py-1"
          />
        </Field>

        <Field label="Name">
          <input
            aria-label="Product name"
            value={draft.name}
            onChange={(e) => set({ name: e.target.value })}
            className="w-full rounded-lg border border-outline px-2 py-1"
          />
        </Field>

        <Field label="Category">
          <select
            aria-label="Category"
            value={draft.category}
            onChange={(e) => set({ category: e.target.value })}
            className="w-full rounded-lg border border-outline px-2 py-1"
          >
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
                {c.isActive ? '' : ' (retired)'}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Brand">
          <input
            aria-label="Brand"
            value={draft.brand}
            onChange={(e) => set({ brand: e.target.value })}
            className="w-full rounded-lg border border-outline px-2 py-1"
          />
        </Field>

        <Field label="Sold by" hint="bag, kg, sheet, m³">
          <input
            aria-label="Unit"
            value={draft.unit}
            onChange={(e) => set({ unit: e.target.value })}
            className="w-full rounded-lg border border-outline px-2 py-1"
          />
        </Field>

        <Field label="GST %" hint="Cement is 28, steel is 18. Follows the goods, not the seller.">
          <input
            aria-label="GST percent"
            value={gstPercent}
            onChange={(e) => setGstPercent(e.target.value)}
            inputMode="decimal"
            className="w-full rounded-lg border border-outline px-2 py-1"
          />
        </Field>
      </div>

      <Field label="Description">
        <textarea
          aria-label="Specification"
          value={draft.specification ?? ''}
          onChange={(e) => set({ specification: e.target.value })}
          rows={2}
          className="w-full rounded-lg border border-outline px-2 py-1"
        />
      </Field>

      <Field label="Image address" hint="Must start with https:// — a path only works on the website.">
        <input
          aria-label="Image URL"
          value={draft.imageUrl ?? ''}
          onChange={(e) => set({ imageUrl: e.target.value === '' ? null : e.target.value })}
          placeholder="https://…"
          className="w-full rounded-lg border border-outline px-2 py-1"
        />
      </Field>

      <label className="flex items-center gap-2 text-sm">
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
          className="rounded-xl bg-on-surface px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
        >
          {isSaving ? 'Saving…' : 'Save product'}
        </button>
        <button type="button" onClick={onCancel} className="px-4 py-2 text-sm font-bold">
          Cancel
        </button>
      </div>
    </form>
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
          className="text-xs font-bold underline"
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
              className="rounded-lg border border-outline px-2 py-1 text-sm"
            />
            <button
              type="button"
              onClick={() => void add()}
              className="rounded-lg border border-outline px-3 py-1 text-xs font-bold"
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
