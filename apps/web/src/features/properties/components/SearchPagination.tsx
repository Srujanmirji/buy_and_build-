import { Link, useSearchParams } from 'react-router';
import { PropertyIcon } from './PropertyIcon';

interface SearchPaginationProps {
  page: number;
  total: number;
  pageSize: number;
}

/** The page numbers to show: first, last, and two either side of this one. */
export function pageWindow(page: number, pageCount: number): Array<number | 'gap'> {
  const shown = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, pageCount])]
    .filter((n) => n >= 1 && n <= pageCount)
    .sort((a, b) => a - b);
  return shown.flatMap((n, index) =>
    index > 0 && n - shown[index - 1] > 1 ? ['gap' as const, n] : [n],
  );
}

/** Links, not buttons: every page is an address a crawler can follow. */
export function SearchPagination({ page, total, pageSize }: SearchPaginationProps) {
  const [params] = useSearchParams();
  const pageCount = Math.ceil(total / pageSize);
  if (pageCount <= 1) return null;

  const hrefFor = (n: number) => {
    const next = new URLSearchParams(params);
    if (n === 1) next.delete('page');
    else next.set('page', String(n));
    return `?${next}`;
  };

  return (
    <nav className="property-pagination" aria-label="Result pages">
      {page > 1 ? (
        <Link to={hrefFor(page - 1)} rel="prev">
          <PropertyIcon name="chevron" />
          Previous
        </Link>
      ) : (
        <span aria-disabled="true">Previous</span>
      )}
      <ol>
        {pageWindow(page, pageCount).map((n, index) =>
          n === 'gap' ? (
            <li key={`gap-${index}`} aria-hidden="true">
              …
            </li>
          ) : (
            <li key={n}>
              <Link
                to={hrefFor(n)}
                aria-current={n === page ? 'page' : undefined}
                aria-label={`Page ${n}`}
              >
                {n}
              </Link>
            </li>
          ),
        )}
      </ol>
      {page < pageCount ? (
        <Link to={hrefFor(page + 1)} rel="next">
          Next
          <PropertyIcon name="chevron" />
        </Link>
      ) : (
        <span aria-disabled="true">Next</span>
      )}
    </nav>
  );
}
