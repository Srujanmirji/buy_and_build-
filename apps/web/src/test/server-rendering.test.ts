import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { PublicListing } from '@buybuild/contracts/types';
import { listingQueryFromParams } from '../features/properties/property-filters';
import * as propertiesPage from '../features/properties/routes/PropertiesPage';
import * as detailPage from '../features/properties/routes/PropertyDetailPage';
import * as placePage from '../features/properties/routes/PlacePage';
import * as searchPage from '../features/properties/routes/PropertySearchPage';
import * as notFound from '../app/errors/not-found';

/**
 * What the server does before it writes any HTML.
 *
 * The pages themselves are covered elsewhere; these are the parts that only
 * exist on the server — the search read from a URL, the 404 a missing listing
 * answers with, and the title and canonical link a crawler or a shared link
 * reads.
 */
vi.mock('../shared/api/listings-search.api', () => ({
  searchListings: vi.fn(),
  fetchPublicListing: vi.fn(),
  fetchSimilarListings: vi.fn(async () => []),
  fetchUnavailableListing: vi.fn(async () => null),
  recordListingView: vi.fn(),
}));

const LISTING: PublicListing = {
  id: 'uuid-1',
  listingCode: 'PROP-2026-000001',
  title: '3 BHK near Gokul Road',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Gokul Road',
  city: 'Hubballi',
  state: 'Karnataka',
  bedrooms: 3,
  builtUpAreaSqft: 1450,
  salePricePaise: 7500000000,
  isVerified: true,
  publishedAt: '2026-08-17T12:00:00.000Z',
} as PublicListing;

function request(url: string): Request {
  return new Request(url);
}

beforeEach(async () => {
  const { searchListings, fetchPublicListing } = await import(
    '../shared/api/listings-search.api'
  );
  vi.mocked(searchListings).mockResolvedValue({ items: [LISTING], total: 1 });
  vi.mocked(fetchPublicListing).mockResolvedValue(LISTING);
});

describe('the search read from a URL', () => {
  it('asks for rentals on the rent tab, and for sales otherwise', () => {
    const now = new Date('2026-10-19T00:00:00.000Z');

    expect(listingQueryFromParams(new URLSearchParams('tab=rent'), 'Hubballi', now).purpose).toBe(
      'rent',
    );
    expect(listingQueryFromParams(new URLSearchParams(''), 'Hubballi', now).purpose).toBe('sale');
  });

  it('maps the commercial and plots tabs to property types', () => {
    const now = new Date('2026-10-19T00:00:00.000Z');

    expect(
      listingQueryFromParams(new URLSearchParams('tab=plots'), 'Hubballi', now).propertyType,
    ).toBe('plot,agricultural');
    expect(
      listingQueryFromParams(new URLSearchParams('tab=commercial'), 'Hubballi', now).propertyType,
    ).toBe('commercial_office,commercial_shop,warehouse,industrial,hospitality,other_commercial');
  });

  it('falls back rather than failing on a tab somebody typed into the URL', () => {
    const query = listingQueryFromParams(
      new URLSearchParams('tab=penthouses'),
      'Hubballi',
      new Date(),
    );

    // An unknown tab is the Buy tab: homes for sale, never commercial or land.
    expect(query.purpose).toBe('sale');
    expect(query.propertyType).toContain('apartment');
    expect(query.propertyType).not.toContain('plot');
  });

  it('uses the city in the URL, and the given place when there is none', () => {
    const now = new Date();

    expect(listingQueryFromParams(new URLSearchParams('city=Dharwad'), 'Hubballi', now).city).toBe(
      'Dharwad',
    );
    expect(listingQueryFromParams(new URLSearchParams(''), 'Hubballi', now).city).toBe('Hubballi');
  });

  it('keeps bedrooms off a plots search, where they mean nothing', () => {
    const query = listingQueryFromParams(
      new URLSearchParams('tab=plots&bhk=3'),
      'Hubballi',
      new Date(),
    );

    expect(query.bedrooms).toBeUndefined();
  });
});

describe('the properties page on the server', () => {
  it('runs the URL’s own search and says which one it ran', async () => {
    const { searchListings } = await import('../shared/api/listings-search.api');

    const data = await propertiesPage.loader({
      request: request('https://buynbuild.app/properties?city=Dharwad&tab=rent'),
      params: {},
      context: {},
    } as never);

    expect(vi.mocked(searchListings).mock.calls[0]?.[0]).toMatchObject({
      city: 'Dharwad',
      purpose: 'rent',
    });
    expect(data.results.total).toBe(1);
    // The browser compares this to the search it would have run, so it does
    // not immediately repeat the one the server already answered.
    expect(JSON.parse(data.queryKey)).toMatchObject({ city: 'Dharwad', purpose: 'rent' });
  });

  it('lets the edge cache the page', () => {
    expect(propertiesPage.headers()['Cache-Control']).toContain('s-maxage=');
  });

  it.each([
    ['a listing page', detailPage],
    ['the properties page', propertiesPage],
    ['the search page', searchPage],
    ['a place page', placePage],
  ])('keeps %s at the edge for at most a minute, and a minute stale, as nothing purges it', (_, page) => {
    const header = page.headers()['Cache-Control'];
    const seconds = (name: string) => Number(new RegExp(`${name}=(\\d+)`).exec(header)?.[1]);

    expect(header).toContain('public');
    expect(seconds('s-maxage')).toBeLessThanOrEqual(60);
    expect(seconds('stale-while-revalidate')).toBeLessThanOrEqual(60);
  });

  it('counts the real listings in the description a search result shows', () => {
    const tags = propertiesPage.meta({
      data: { queryKey: '{}', results: { items: [LISTING], total: 1 } },
    } as never) as Array<{ name?: string; content?: string; title?: string }>;

    expect(tags.find((tag) => tag.title)?.title).toContain('Properties for sale and rent');
    expect(tags.find((tag) => tag.name === 'description')?.content).toContain('1 property');
  });
});

describe('which searches a search engine may list', () => {
  async function tagsFor(search: string, total = 1) {
    const { searchListings } = await import('../shared/api/listings-search.api');
    vi.mocked(searchListings).mockResolvedValue({ items: total ? [LISTING] : [], total });
    const data = await searchPage.loader({
      request: request(`https://buynbuild.app/properties/search${search}`),
    } as never);
    const tags = searchPage.meta({ data, location: { search } } as never) as Array<{
      name?: string;
      content?: string;
      rel?: string;
      href?: string;
    }>;
    return {
      robots: tags.find((tag) => tag.name === 'robots')?.content,
      canonical: tags.find((tag) => tag.rel === 'canonical')?.href,
    };
  }

  it.each([
    ['?city=Hubballi', 'city=Hubballi'],
    ['?tab=rent&city=Hubballi', 'city=Hubballi&tab=rent'],
    ['?city=Hubballi&tab=buy', 'city=Hubballi'],
  ])('lists a city and tab with results, at one address: %s', async (search, canonical) => {
    expect(await tagsFor(search)).toEqual({
      robots: undefined,
      canonical: `https://buynbuild.app/properties/search?${canonical}`,
    });
  });

  it.each(['?city=Hubballi&owner=1', '?city=Hubballi&budget=50-75', '?city=Hubballi&page=2'])(
    'keeps a filtered search out: %s',
    async (search) => {
      expect(await tagsFor(search)).toEqual({ robots: 'noindex, follow', canonical: undefined });
    },
  );

  it('keeps a city with nothing in it out', async () => {
    expect(await tagsFor('?city=Mumbai', 0)).toEqual({ robots: 'noindex, follow', canonical: undefined });
  });
});

describe('one listing on the server', () => {
  it('sends the listing and its canonical address', async () => {
    const data = await detailPage.loader({
      request: request('https://buynbuild.app/properties/PROP-2026-000001?utm_source=whatsapp'),
      params: { propertySlug: 'PROP-2026-000001' },
      context: {},
    } as never);

    expect(data.listing?.title).toBe('3 BHK near Gokul Road');
    // No query string: a shared link with a tracking parameter must not become
    // a second URL for the same listing.
    expect(data.canonicalUrl).toBe('https://buynbuild.app/properties/PROP-2026-000001');
  });

  it('answers 404 for a listing that is not published, rather than redirecting', async () => {
    const { fetchPublicListing } = await import('../shared/api/listings-search.api');
    vi.mocked(fetchPublicListing).mockResolvedValue(null);

    const thrown = await detailPage
      .loader({
        request: request('https://buynbuild.app/properties/PROP-0000-000000'),
        params: { propertySlug: 'PROP-0000-000000' },
        context: {},
      } as never)
      .catch((error: unknown) => error);

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).status).toBe(404);
  });

  it('turns a paused listing into the unavailable page rather than a 404', async () => {
    const { fetchPublicListing, fetchUnavailableListing } = await import('../shared/api/listings-search.api');
    vi.mocked(fetchPublicListing).mockResolvedValue(null);
    const stub = {
      listingCode: 'PROP-2026-000009',
      title: 'Paused flat',
      city: 'Hubballi',
      localityPublic: 'Vidyanagar',
      propertyType: 'apartment',
      reason: 'paused' as const,
    };
    vi.mocked(fetchUnavailableListing).mockResolvedValue(stub);

    const data = await detailPage.loader({
      request: request('https://buynbuild.app/properties/PROP-2026-000009'),
      params: { propertySlug: 'PROP-2026-000009' },
      context: {},
    } as never);

    expect(data.listing).toBeNull();
    expect(data.unavailable).toEqual(stub);
    const tags = detailPage.meta({ data } as never) as Array<{ name?: string; content?: string }>;
    expect(tags.find((tag) => tag.name === 'robots')?.content).toBe('noindex');
  });

  it('keeps a sold or rented page out of the index, and a live one in', () => {
    const robots = (listing: PublicListing) =>
      (
        detailPage.meta({
          data: { listing, unavailable: null, canonicalUrl: 'https://buynbuild.app/properties/PROP-2026-000001' },
        } as never) as Array<{ name?: string }>
      ).some((tag) => tag.name === 'robots');

    expect(robots({ ...LISTING, isAvailable: false })).toBe(true);
    expect(robots({ ...LISTING, isAvailable: true })).toBe(false);
  });

  it('titles and describes itself from what the listing actually stores', () => {
    const tags = detailPage.meta({
      data: {
        listing: LISTING,
        canonicalUrl: 'https://buynbuild.app/properties/PROP-2026-000001',
      },
    } as never) as Array<{
      title?: string;
      name?: string;
      property?: string;
      rel?: string;
      href?: string;
      content?: string;
    }>;

    expect(tags.find((tag) => tag.title)?.title).toBe('3 BHK near Gokul Road — Buy N Build');

    const description = tags.find((tag) => tag.name === 'description')?.content ?? '';
    expect(description).toContain('3 BHK');
    expect(description).toContain('Gokul Road, Hubballi');
    expect(description).toContain('₹7.5 Cr');

    expect(tags.find((tag) => tag.rel === 'canonical')?.href).toBe(
      'https://buynbuild.app/properties/PROP-2026-000001',
    );
    expect(tags.find((tag) => tag.property === 'og:title')?.content).toBe('3 BHK near Gokul Road');
  });

  it('says nothing confident about a listing it could not load', () => {
    const tags = detailPage.meta({ data: undefined } as never) as Array<{ title?: string }>;

    expect(tags[0]?.title).toContain('not found');
  });
});

describe('a URL that matches nothing', () => {
  it('answers 404 instead of a page that merely looks like one', () => {
    let thrown: unknown;
    try {
      notFound.loader();
    } catch (error: unknown) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).status).toBe(404);
  });
});
