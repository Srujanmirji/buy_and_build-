import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { MetaFunction } from 'react-router';
import type { PublicListing } from '@buybuild/contracts/types';
import { formatPropertyPrice } from '@buybuild/utils/formatters';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { useIsHydrated } from '../../../shared/hooks/use-is-hydrated';
import { fetchPublicListing } from '../../../shared/api/listings-search.api';
import { placeName } from '../../../shared/lib/place-name';
import { COMPARE, readList, useBrowserList, writeList } from '../../../shared/lib/browser-lists';
import { humanise, listingFacts, ratePerSqft } from '../listing-facts';
import { headlineArea, listingGroups } from '../listing-details';
import { PropertyIcon } from '../components/PropertyIcon';

export const meta: MetaFunction = () => [
  { title: 'Compare properties — Buy N Build' },
  // Every visitor's comparison is their own; there is nothing here to index.
  { name: 'robots', content: 'noindex' },
];

type Row = [label: string, value: (listing: PublicListing) => string | null];

const HEADLINE_ROWS: Row[] = [
  [
    'Price',
    (l) => {
      const paise = l.purpose === 'sale' ? l.salePricePaise : l.monthlyRentPaise;
      return paise
        ? `${formatPropertyPrice(paise)}${l.purpose === 'rent' ? ' a month' : ''}`
        : 'On request';
    },
  ],
  [
    'Rate',
    (l) => (ratePerSqft(l) === null ? null : `₹${ratePerSqft(l)?.toLocaleString('en-IN')} / sq ft`),
  ],
  ['Type', (l) => humanise(l.propertyType)],
  ['Locality', (l) => placeName(l.localityPublic, l.city)],
  [
    'Bedrooms',
    (l) => (l.bedrooms == null ? null : l.bedrooms === 0 ? '1 RK' : `${l.bedrooms} BHK`),
  ],
  ['Bathrooms', (l) => (l.bathrooms == null ? null : `${l.bathrooms}`)],
  ['Area', (l) => headlineArea(l)],
  ['Verified', (l) => (l.isVerified ? 'Yes' : 'No')],
];

/** The headline rows, then every fact any of them states, in a stable order. */
export function compareRows(listings: PublicListing[]): Array<{ label: string; values: string[] }> {
  const factsByListing = listings.map((listing) => {
    const facts = new Map<string, string>();
    // A label that two groups share keeps its first value.
    for (const fact of [...listingFacts(listing), ...listingGroups(listing).flatMap((group) => group.facts)]) {
      if (!facts.has(fact.label)) facts.set(fact.label, fact.value);
    }
    return facts;
  });
  const factLabels = [...new Set(factsByListing.flatMap((facts) => [...facts.keys()]))];
  return [
    ...HEADLINE_ROWS.map(([label, value]) => ({
      label,
      values: listings.map((l) => value(l) ?? '—'),
    })),
    ...factLabels.map((label) => ({
      label,
      values: factsByListing.map((facts) => facts.get(label) ?? '—'),
    })),
  ];
}

export function ComparePage() {
  const isHydrated = useIsHydrated();
  const codes = useBrowserList<string>(COMPARE.key);
  const [listings, setListings] = useState<PublicListing[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const codesKey = codes.join(',');

  useEffect(() => {
    if (!isHydrated) return;
    let isCurrent = true;
    setIsLoading(true);
    Promise.all(
      codesKey
        .split(',')
        .filter(Boolean)
        .map((code) => fetchPublicListing(code)),
    )
      .then((found) => {
        if (!isCurrent) return;
        // A listing taken down since it was picked simply drops out.
        setListings(found.filter((listing): listing is PublicListing => listing !== null));
        setLoadError('');
      })
      .catch((error: unknown) => {
        if (isCurrent)
          setLoadError(error instanceof Error ? error.message : 'Could not load these listings.');
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [codesKey, isHydrated, attempt]);

  const remove = (code: string) =>
    writeList(
      COMPARE.key,
      readList<string>(COMPARE.key).filter((existing) => existing !== code),
    );

  return (
    <div className="property-container property-tools-page">
      <header className="property-page-intro">
        <h1>Compare properties</h1>
        <p>Up to {COMPARE.max} listings side by side. Your picks stay in this browser only.</p>
      </header>

      {(!isHydrated || isLoading) && (
        <div
          className="property-card-skeleton property-compare-skeleton"
          role="status"
          aria-label="Loading comparison"
        />
      )}

      {isHydrated && !isLoading && loadError && (
        <div className="property-error" role="alert">
          <p>{loadError}</p>
          <button
            type="button"
            className="property-outline-button"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Try again
          </button>
        </div>
      )}

      {isHydrated && !isLoading && !loadError && listings.length === 0 && (
        <div className="property-empty" role="status">
          <PropertyIcon name="chart" />
          <h2>Nothing to compare yet.</h2>
          <p>Choose Compare on up to {COMPARE.max} listings, then come back here.</p>
          <Link className="property-primary-button" to="/properties/search">
            Browse properties
          </Link>
        </div>
      )}

      {isHydrated && !isLoading && !loadError && listings.length > 0 && (
        <div
          className="property-compare-scroll"
          tabIndex={0}
          role="region"
          aria-label="Comparison table"
        >
          <table className="property-compare-table">
            <thead>
              <tr>
                <td />
                {listings.map((listing) => (
                  <th key={listing.listingCode} scope="col">
                    <Link to={`/properties/${listing.listingCode}`}>{listing.title}</Link>
                    <button
                      type="button"
                      className="property-text-button"
                      onClick={() => remove(listing.listingCode)}
                      aria-label={`Remove ${listing.title} from comparison`}
                    >
                      Remove
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {compareRows(listings).map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  {row.values.map((value, index) => (
                    <td key={index}>{value}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default ComparePage;

export { RouteErrorBoundary as ErrorBoundary };
