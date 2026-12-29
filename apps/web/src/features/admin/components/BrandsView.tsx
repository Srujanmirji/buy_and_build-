import { useEffect, useMemo, useState } from 'react';
import type { AdminBrand } from '@buybuild/contracts/types';
import { fetchAdminBrands, mergeBrands, saveBrand } from '../admin.api';

/**
 * The brand list, and the tool for folding duplicates into one.
 *
 * `skus.brand` was free text and free text splits. One import put JSW under six
 * spellings — JSW, JSW Steel, JSW Cement, JSW NeoSteel, JSW One MSME, JSW
 * Vishwas — so twenty-nine products sat on six pages and a buyer browsing by
 * brand found a sixth of the range each time.
 *
 * The folding is not automatic on purpose. JSW Steel and JSW Cement are
 * genuinely different businesses to a buyer, so merging by name similarity
 * would be as wrong as leaving them apart. This screen shows the evidence — the
 * product count beside each spelling — and somebody who knows the market
 * decides.
 */
export function BrandsView() {
  const [brands, setBrands] = useState<AdminBrand[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [mergeFrom, setMergeFrom] = useState<AdminBrand | null>(null);

  const load = () =>
    fetchAdminBrands()
      .then(setBrands)
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : 'Could not load brands.'),
      );

  useEffect(() => {
    let isCurrent = true;
    fetchAdminBrands()
      .then((rows) => isCurrent && setBrands(rows))
      .catch((cause: unknown) => {
        if (isCurrent) {
          setError(cause instanceof Error ? cause.message : 'Could not load brands.');
        }
      })
      .finally(() => isCurrent && setIsLoading(false));

    return () => {
      isCurrent = false;
    };
  }, []);

  /**
   * Brands whose name begins with another brand's name.
   *
   * Not a merge — a prompt. "JSW Steel" starting with "JSW" is the shape of a
   * split, and it is also the shape of two real businesses. The screen says
   * which pairs are worth a look and leaves the judgement alone.
   */
  const likelySplits = useMemo(() => {
    const byLength = [...brands].sort((a, b) => a.name.length - b.name.length);
    const pairs: { shorter: AdminBrand; longer: AdminBrand }[] = [];

    for (const shorter of byLength) {
      for (const longer of byLength) {
        if (shorter.slug === longer.slug) continue;
        if (longer.name.length <= shorter.name.length) continue;
        if (longer.name.toLowerCase().startsWith(`${shorter.name.toLowerCase()} `)) {
          pairs.push({ shorter, longer });
        }
      }
    }
    return pairs;
  }, [brands]);

  const shown = brands.filter((brand) =>
    search.trim() === '' ? true : brand.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  if (isLoading) return <p className="text-sm text-on-surface-variant">Loading brands…</p>;

  return (
    <div className="space-y-6" data-testid="brands-view">
      <div>
        <h2 className="text-lg font-bold text-on-surface">Brands</h2>
        <p className="text-sm text-on-surface-variant">
          Buyers browse by brand, so one brand under two spellings is one brand on two pages with
          half its range each. Fold the duplicates; leave the ones that are really different.
        </p>
      </div>

      {error !== '' && (
        <p role="alert" className="text-sm font-bold text-rose-700">
          {error}
        </p>
      )}
      {notice !== '' && (
        <p role="status" className="text-sm font-bold text-emerald-700">
          {notice}
        </p>
      )}

      {likelySplits.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
          <p className="text-sm font-bold text-amber-900">
            {likelySplits.length} {likelySplits.length === 1 ? 'pair looks' : 'pairs look'} like the
            same brand
          </p>
          <p className="mt-1 text-xs text-amber-900">
            One name starts with another. Often a split; sometimes two real businesses — JSW Steel
            and JSW Cement are not the same thing to a buyer.
          </p>
          <ul className="mt-3 space-y-1">
            {likelySplits.slice(0, 8).map(({ shorter, longer }) => (
              <li key={`${shorter.slug}-${longer.slug}`} className="text-xs text-amber-900">
                <strong>{longer.name}</strong> ({longer.productCount}) and{' '}
                <strong>{shorter.name}</strong> ({shorter.productCount})
              </li>
            ))}
          </ul>
        </div>
      )}

      <label className="block max-w-sm text-xs font-bold text-on-surface-variant">
        Search
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Brand name"
          className="mt-1 w-full rounded-xl border border-outline-variant px-3 py-2 text-sm font-normal text-on-surface"
        />
      </label>

      {mergeFrom !== null && (
        <MergePanel
          from={mergeFrom}
          brands={brands.filter((b) => b.slug !== mergeFrom.slug)}
          onCancel={() => setMergeFrom(null)}
          onMerged={async (moved, into) => {
            setMergeFrom(null);
            setNotice(
              `${moved} ${moved === 1 ? 'product' : 'products'} moved to ${into}. "${mergeFrom.name}" is gone.`,
            );
            await load();
          }}
        />
      )}

      <BrandTable
        brands={shown}
        onMerge={setMergeFrom}
        onRenamed={async () => {
          setNotice('Renamed. The key is unchanged, so nothing that points at it breaks.');
          await load();
        }}
      />

      <p className="text-xs text-on-surface-variant">
        {shown.length} of {brands.length} brands
      </p>
    </div>
  );
}

function MergePanel({
  from,
  brands,
  onCancel,
  onMerged,
}: {
  from: AdminBrand;
  brands: AdminBrand[];
  onCancel: () => void;
  onMerged: (moved: number, into: string) => void;
}) {
  const [into, setInto] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [failure, setFailure] = useState('');

  const target = brands.find((b) => b.slug === into);

  return (
    <div
      data-testid="brand-merge-panel"
      className="space-y-3 rounded-2xl border border-on-surface bg-surface-variant p-4"
    >
      <p className="text-sm font-bold text-on-surface">
        Fold &ldquo;{from.name}&rdquo; into another brand
      </p>
      <p className="text-xs text-on-surface-variant">
        Its {from.productCount} {from.productCount === 1 ? 'product moves' : 'products move'}, and
        &ldquo;{from.name}&rdquo; is removed. This cannot be undone from here — the products keep
        their new brand and you would have to move them back by hand.
      </p>

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-bold text-on-surface-variant">
          Keep
          <select
            value={into}
            onChange={(e) => setInto(e.target.value)}
            className="mt-1 block min-w-[220px] rounded-xl border border-outline-variant px-3 py-2 text-sm font-normal text-on-surface"
          >
            <option value="">Choose a brand…</option>
            {brands.map((brand) => (
              <option key={brand.slug} value={brand.slug}>
                {brand.name} ({brand.productCount})
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          disabled={into === '' || isSaving}
          aria-describedby={into === '' ? 'brand-merge-why' : undefined}
          onClick={() => {
            setIsSaving(true);
            setFailure('');
            mergeBrands({ from: from.slug, into })
              .then((result) => onMerged(result.moved, result.into))
              .catch((cause: unknown) =>
                setFailure(cause instanceof Error ? cause.message : 'Could not merge.'),
              )
              .finally(() => setIsSaving(false));
          }}
          className="rounded-xl bg-on-surface px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          {isSaving
            ? 'Merging…'
            : target
              ? `Move ${from.productCount} to ${target.name}`
              : 'Merge'}
        </button>

        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-outline-variant px-4 py-2 text-sm font-bold text-on-surface"
        >
          Cancel
        </button>
      </div>
      {into === '' && (
        <p id="brand-merge-why" className="text-xs font-medium text-on-surface-variant">
          Choose the brand to keep first.
        </p>
      )}

      {failure !== '' && (
        <p role="alert" className="text-sm font-bold text-rose-700">
          {failure}
        </p>
      )}
    </div>
  );
}

function BrandTable({
  brands,
  onMerge,
  onRenamed,
}: {
  brands: AdminBrand[];
  onMerge: (brand: AdminBrand) => void;
  onRenamed: () => void;
}) {
  if (brands.length === 0) {
    return (
      <p data-testid="brands-empty" className="text-sm text-on-surface-variant">
        Nothing matches that.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-outline-variant">
      <table className="w-full text-sm">
        <thead className="bg-surface-variant text-xs uppercase text-on-surface-variant">
          <tr>
            <th className="p-3 text-left">Brand</th>
            <th className="p-3 text-left">Key</th>
            <th className="p-3 text-right">Products</th>
            <th className="p-3 text-left" />
          </tr>
        </thead>
        <tbody>
          {brands.map((brand) => (
            <BrandRow key={brand.slug} brand={brand} onMerge={onMerge} onRenamed={onRenamed} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BrandRow({
  brand,
  onMerge,
  onRenamed,
}: {
  brand: AdminBrand;
  onMerge: (brand: AdminBrand) => void;
  onRenamed: () => void;
}) {
  const [name, setName] = useState(brand.name);
  const [isSaving, setIsSaving] = useState(false);
  const hasChanged = name.trim() !== brand.name && name.trim() !== '';

  return (
    <tr className={`border-t border-outline-variant ${brand.isActive ? '' : 'opacity-55 dark:opacity-75'}`}>
      <td className="p-3">
        <input
          aria-label={`Name for ${brand.name}`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full max-w-[240px] rounded-lg border border-outline-variant px-2 py-1 text-sm font-bold text-on-surface"
        />
      </td>
      <td className="p-3 font-mono text-xs text-on-surface-variant">{brand.slug}</td>
      <td className="p-3 text-right tabular-nums">{brand.productCount}</td>
      <td className="p-3">
        <div className="flex justify-end gap-3">
          {hasChanged && (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => {
                setIsSaving(true);
                saveBrand({
                  slug: brand.slug,
                  name: name.trim(),
                  sortOrder: brand.sortOrder,
                  isActive: brand.isActive,
                })
                  .then(onRenamed)
                  .finally(() => setIsSaving(false));
              }}
              className="-my-2 inline-flex min-h-11 min-w-11 items-center justify-center text-xs font-bold underline"
            >
              {isSaving ? 'Saving…' : 'Save name'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onMerge(brand)}
            className="-my-2 inline-flex min-h-11 min-w-11 items-center justify-center text-xs font-bold underline text-on-surface-variant"
          >
            Merge
          </button>
        </div>
      </td>
    </tr>
  );
}
