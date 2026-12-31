import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { PublicListing } from '@buybuild/contracts/types';
import { listingQueryFromParams } from '../shared/lib/property-filters';
import * as propertiesPage from '../features/properties/routes/PropertiesPage';
import * as detailPage from '../features/properties/routes/PropertyDetailPage';
import * as placePage from '../features/properties/routes/PlacePage';
import * as searchPage from '../features/properties/routes/PropertySearchPage';
import * as notFound from '../app/errors/not-found';
import * as categoryPage from '../features/materials/routes/MaterialCategoryPage';
import * as providerPage from '../features/services/routes/ProviderDetailPage';
import * as groupPage from '../features/services/routes/ServiceGroupPage';
import * as root from '../root';
import routes from '../routes';
import { PRIVATE_ROUTES } from '../seo/private-pages';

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
      location: { search: '' },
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

interface PageTag {
  title?: string;
  name?: string;
  property?: string;
  content?: string;
  rel?: string;
  href?: string;
}
type PageMeta = (args: never) => PageTag[];

/** What a page's `meta` is given on the server: its own data, and the root's in `matches`. */
const metaArgs = (data: unknown, { search = '', params = {} } = {}) =>
  ({
    data,
    params,
    location: { search },
    matches: [{ loaderData: root.loader({ request: request('https://buynbuild.app/') } as never) }],
  }) as never;

const canonicalsOf = (tags: PageTag[]) =>
  tags.filter((tag) => tag.rel === 'canonical').map((tag) => tag.href);
const robotsOf = (tags: PageTag[]) => tags.find((tag) => tag.name === 'robots')?.content;

describe('the one address of every public page', () => {
  /** Every page at a fixed address, by the module routes.ts gives it. */
  const modules = import.meta.glob<{ meta?: PageMeta }>([
    '../app/**/*.tsx',
    '../features/**/routes/*.tsx',
    '!../**/*.test.tsx',
  ]);
  type Entry = { id?: string; path?: string; index?: boolean; file: string; children?: Entry[] };
  const flat = (entries: Entry[]): Entry[] =>
    entries.flatMap((entry) => [entry, ...flat(entry.children ?? [])]);
  const metaAt = async (path: string) => {
    const entry = flat(routes as Entry[]).find((route) => route.path === path)!;
    return (await modules[`../${entry.file}`]!()).meta!;
  };
  /** Enough of each loader's answer for a page to count as having something on it. */
  const someData = {
    total: 1,
    results: { items: [], total: 1 },
    cities: [{ name: 'Hubballi', slug: 'hubballi', total: 8 }],
    origin: 'https://buynbuild.app',
    canonicalUrl: 'https://buynbuild.app/properties/in',
  };

  const INDEXED: [string, string][] = [
    ['properties', '/properties'],
    ['properties/in', '/properties/in'],
    ['properties/post', '/properties/post'],
    ['properties/tools', '/properties/tools'],
    ['properties/projects', '/properties/projects'],
    ['properties/builders', '/properties/builders'],
    ['materials', '/materials'],
    ['services', '/services'],
    ['services/experts', '/services/experts'],
    ['services/plans', '/services/plans'],
    ['services/list-your-business', '/services/list-your-business'],
    // Two addresses for one page name the same one.
    ['services/become-a-provider', '/services/list-your-business'],
    ['help', '/support'],
    ['support', '/support'],
    ['premium', '/premium'],
    ['seller', '/seller'],
    ['agent', '/agent'],
    ['about', '/about'],
    ['contact', '/contact'],
    ['privacy', '/privacy'],
    ['terms', '/terms'],
    ['delete-account', '/delete-account'],
  ];

  it.each(INDEXED)('/%s is indexed at %s', async (path, address) => {
    const tags = (await metaAt(path))(metaArgs(someData));

    expect(canonicalsOf(tags)).toEqual([`https://buynbuild.app${address}`]);
    expect(robotsOf(tags)).toBeUndefined();

    // And what a chat shows of a link to it.
    const shared = Object.fromEntries(
      tags.filter((tag) => tag.property).map((tag) => [tag.property, tag.content]),
    );
    expect(shared).toMatchObject({
      'og:title': tags.find((tag) => tag.title)?.title,
      'og:description': tags.find((tag) => tag.name === 'description')?.content,
      'og:url': `https://buynbuild.app${address}`,
      'og:image': 'https://buynbuild.app/hd_architectural_villa.jpg',
    });
    expect(tags.find((tag) => tag.name === 'twitter:card')?.content).toBe('summary_large_image');
  });

  it('covers every page at a fixed address that is not private or noindex', async () => {
    const isOpen = (entry: Entry) =>
      !PRIVATE_ROUTES.has(entry.id ?? entry.file.replace(/\.tsx?$/, ''));
    const open = (entries: Entry[]): Entry[] =>
      entries.filter(isOpen).flatMap((entry) => [entry, ...open(entry.children ?? [])]);
    const unlisted: string[] = [];
    for (const { path, file } of open(routes as Entry[])) {
      if (!path || /[:*]/.test(path) || !modules[`../${file}`]) continue;
      if (INDEXED.some(([listed]) => listed === path)) continue;
      const { meta } = await modules[`../${file}`]!();
      if (!meta || !robotsOf(meta(metaArgs(someData)))) unlisted.push(path);
    }

    // The search has an address per city and tab, covered above; the other only redirects.
    expect(unlisted).toEqual(['properties/search', 'services/become-an-expert']);
  });

  it.each([
    ['properties', '?tab=rent'],
    ['properties/projects', '?city=Hubballi'],
    ['properties/builders', '?verified=true'],
    ['materials', '?category=cement'],
    ['services', '?serviceFilter=painter'],
    ['services/experts', '?q=architect'],
  ])('/%s filtered by %s is kept out, as a filtered search is', async (path, search) => {
    const tags = (await metaAt(path))(metaArgs(someData, { search }));

    expect(robotsOf(tags)).toBe('noindex, follow');
    expect(canonicalsOf(tags)).toEqual([]);
    // A shared link to a filtered list must open that list, not the whole one.
    expect(tags.some((tag) => tag.property === 'og:url')).toBe(false);
    expect(tags.some((tag) => tag.property === 'og:image')).toBe(true);
  });

  it.each(['properties', 'materials', 'services'])(
    '/%s opened from an ad or a shared link is still the one page',
    async (path) => {
      const search = '?utm_source=whatsapp&utm_medium=social&fbclid=x1';
      const tags = (await metaAt(path))(metaArgs(someData, { search }));

      expect(robotsOf(tags)).toBeFalsy();
      expect(canonicalsOf(tags)).toEqual([`https://buynbuild.app/${path}`]);
    },
  );

  it('a project’s shared link shows the project’s own photo', async () => {
    const { meta } = await import('../features/properties/routes/ProjectDetailPage');
    const project = {
      name: 'Green Acres',
      builder: { name: 'Acme Homes' },
      localityPublic: 'Vidyanagar',
      city: 'Hubballi',
      projectCode: 'PROJ-1',
      constructionStatus: 'ready',
      pricePaiseFrom: null,
      pricePaiseTo: null,
      coverImageUrl: '/v1/media/cover',
    };

    expect(meta(metaArgs(project) as never)).toContainEqual({
      property: 'og:image',
      content: 'https://buynbuild.app/v1/media/cover',
    });
  });

  it('follows the scheme the visitor used, not the one behind the proxy', () => {
    const behindProxy = new Request('http://buynbuild.app/about', {
      headers: { 'X-Forwarded-Proto': 'https' },
    });

    expect(root.loader({ request: behindProxy } as never)).toEqual({
      origin: 'https://buynbuild.app',
    });
    expect(root.shouldRevalidate()).toBe(false);
  });

  it('gives a materials category its own, and none to one that does not exist', async () => {
    const data = await categoryPage.loader({
      params: { categorySlug: 'doors_windows' },
      request: request('https://buynbuild.app/materials/category/doors_windows/?x=1'),
    } as never);
    const meta = categoryPage.meta as unknown as PageMeta;

    expect(canonicalsOf(meta(metaArgs(data)))).toEqual([
      'https://buynbuild.app/materials/category/doors_windows',
    ]);
    expect(robotsOf(meta(metaArgs(undefined)))).toBe('noindex');
  });

  it('gives a services group its own, and none to one that does not exist', () => {
    const meta = groupPage.meta as unknown as PageMeta;
    const tagsAt = (section: string, group: string) =>
      meta(metaArgs(null, { params: { section, group } }));
    const workers = tagsAt('build-and-repair', 'construction-workers');

    expect(canonicalsOf(workers)).toEqual([
      'https://buynbuild.app/services/build-and-repair/construction-workers',
    ]);
    expect(workers[0]?.title).toBe('Construction Workers — Buy N Build');
    expect(robotsOf(tagsAt('build-and-repair', 'no-such-group'))).toBe('noindex');
  });

  it('promises no reviews of a professional, who may have none', async () => {
    const services = (await metaAt('services'))(metaArgs(null));
    const professional = (providerPage.meta as unknown as PageMeta)(
      metaArgs({ name: 'Asha Rao', path: '/services/PRO-1' }),
    );

    for (const tag of [...services, ...professional]) {
      expect(tag.content ?? '').not.toMatch(/rating|review/i);
    }
  });

  it('gives a professional the address their own links use', () => {
    const meta = providerPage.meta as unknown as PageMeta;
    const tags = meta(metaArgs({ name: 'Asha Rao', path: '/services/experts/PRO-1' }));

    expect(canonicalsOf(tags)).toEqual(['https://buynbuild.app/services/experts/PRO-1']);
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
