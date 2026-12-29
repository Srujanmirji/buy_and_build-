import { describe, test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { PropertiesPage } from '../routes/PropertiesPage';

/**
 * The page now renders listings from the server rather than from two
 * hand-written cards, so these use a stubbed search. The rules being checked
 * are unchanged: an ad may sit alongside the results but must never outrank or
 * reorder them.
 */
vi.mock('../../../shared/api/listings-search.api', () => ({ searchListings: vi.fn() }));

const listing = (id: string, title: string) => ({
  id,
  listingCode: `PROP-2026-${id}`,
  title,
  description: '',
  purpose: 'sale' as const,
  propertyType: 'apartment' as const,
  localityPublic: 'Gokul Road',
  city: 'Hubballi',
  state: 'Karnataka',
  pincode: '580030',
  bedrooms: 3,
  bathrooms: 2,
  builtUpAreaSqft: 1450,
  salePricePaise: 7500000000,
  monthlyRentPaise: null,
  isVerified: true,
  isAvailable: true,
  coverImageUrl: null,
  publishedAt: '2026-08-17T12:00:00.000Z',
});

const ORGANIC = [
  listing('000001', 'First organic listing'),
  listing('000002', 'Second organic listing'),
];

async function renderPageWithResults() {
  const { searchListings } = await import('../../../shared/api/listings-search.api');
  vi.mocked(searchListings).mockResolvedValue({ items: ORGANIC, total: ORGANIC.length });
  render(
    <MemoryRouter initialEntries={['/properties']}>
      <PropertiesPage />
    </MemoryRouter>,
  );
  return screen.findByText('First organic listing');
}

/** The results, by their heading — the page sits inside the layout's <main>. */
const resultsRegion = () =>
  screen.getByRole('region', { name: /^Properties (for sale|to rent) in/ });

describe('Properties results', () => {
  test('with nothing published, it does not offer the newest of 0', async () => {
    const { searchListings } = await import('../../../shared/api/listings-search.api');
    vi.mocked(searchListings).mockResolvedValue({ items: [], total: 0 });
    render(
      <MemoryRouter initialEntries={['/properties']}>
        <PropertiesPage />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('listings-empty')).toBeInTheDocument();
    expect(screen.queryByText(/newest of 0/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Post a property' })).toHaveAttribute(
      'href',
      '/properties/post',
    );
  });

  test('3. The first result is the first listing the server returned', async () => {
    await renderPageWithResults();

    // Every level-3 heading in the results is a card; the first must be a real listing.
    const headings = within(resultsRegion()).getAllByRole('heading', { level: 3 });
    expect(headings[0]?.textContent).toContain('First organic listing');
  });

  test('4. Organic listings keep the order the server returned', async () => {
    await renderPageWithResults();

    const titles = within(resultsRegion())
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent ?? '');

    expect(titles.indexOf('First organic listing')).toBeLessThan(
      titles.indexOf('Second organic listing'),
    );
  });

  test('6 & 7. No invented market data beside the results', async () => {
    await renderPageWithResults();

    // The sidebar used to show Hyderabad price trends on every city's page.
    expect(screen.queryByText(/HITEC City|Gachibowli|Price Trends|8\.35%/)).not.toBeInTheDocument();
  });

  test('10. The page makes no third-party request', async () => {
    // The page does call our own search endpoint now — that is the point of it.
    // What must not appear is a request to anyone else: ad networks and
    // tracking pixels are exactly what this guards.
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await renderPageWithResults();

    const hosts = fetchSpy.mock.calls
      .map(([input]) => String(input))
      .filter((url) => /^https?:\/\//.test(url));

    expect(hosts).toEqual([]);
    fetchSpy.mockRestore();
  });
});
