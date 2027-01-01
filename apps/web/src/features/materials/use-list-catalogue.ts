import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchCataloguePage } from '../../shared/api/orders.api';
import type { ListedProduct } from './components/EnquiryListItem';

type Catalogue = Awaited<ReturnType<typeof fetchCataloguePage>>['items'];

/** The catalogue's answer, and what was asked: rows for other codes are not in it. */
interface Answer {
  pincode: string;
  codes: string[];
  rows: Catalogue;
}

/**
 * The listed products and who sells them here: one row per shop's offer. The
 * last answer stays while a newer one is read, so a change does not blank the
 * page; `here` is null until there is one for this pincode.
 */
export function useListCatalogue(codesKey: string, pincode: string) {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (codesKey === '') return;
    let isCurrent = true;
    const codes = codesKey.split(',');
    setLoadError('');
    fetchCataloguePage({ pincode, codes })
      .then(({ items: rows }) => {
        if (isCurrent) setAnswer({ pincode, codes, rows });
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setLoadError(error instanceof Error ? error.message : 'Could not load your list.');
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [codesKey, pincode, attempt]);

  const here = answer?.pincode === pincode ? answer : null;

  /** By code. A code asked for and missing here is no longer listed. */
  const products = useMemo(() => {
    const found = new Map<string, ListedProduct>();
    for (const code of here?.codes ?? []) {
      const rows = here?.rows.filter((row) => row.skuCode === code) ?? [];
      const [first] = rows;
      if (!first) continue;
      found.set(code, {
        name: first.name,
        unit: first.unit,
        category: first.category,
        subcategory: first.subcategory,
        imageUrl: first.imageUrl,
        priceRange: first.priceRange,
        shopCount: new Set(rows.flatMap((row) => (row.sellerId ? [row.sellerId] : []))).size,
      });
    }
    return found;
  }, [here]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  return { here, products, loadError, retry };
}
