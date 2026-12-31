import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { PlaceSummary, PublicListing } from '@buybuild/contracts/types';
import * as placePage from '../routes/PlacePage';
import * as placesIndex from '../routes/PlacesIndexPage';

/**
 * City and locality pages: what the server sends a crawler, and what the page
 * refuses to make up.
 */
vi.mock('../places.api', () => ({
  fetchPlace: vi.fn(),
  fetchPlaceCities: vi.fn(),
}));

const LISTING: PublicListing = {
  id: 'uuid-1',
  listingCode: 'PROP-2026-000001',
  title: '3 BHK near Vidyanagar',
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  salePricePaise: 7500000000,
  isVerified: false,
  isAvailable: true,
  publishedAt: '2026-08-17T12:00:00.000Z',
};

const VIDYANAGAR: PlaceSummary = {
  city: 'Hubballi',
  citySlug: 'hubballi',
  locality: 'Vidyanagar',
  localitySlug: 'vidyanagar',
  total: 4,
  saleCount: 3,
  rentCount: 1,
  medianPricePerSqftPaise: 520000,
  medianMonthlyRentPaise: null,
  listings: [LISTING],
  localities: [{ name: 'Gokul Road', slug: 'gokul-road', total: 3 }],
};

const request = (url: string) => new Request(url);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('a locality page on the server', () => {
  it('sends an old spelling to the city’s own address for good, keeping the rest of the link', async () => {
    const { fetchPlace } = await import('../places.api');
    vi.mocked(fetchPlace).mockResolvedValue(VIDYANAGAR);
    const visit = (params: Record<string, string>, path: string) =>
      placePage
        .loader({ request: request(`https://buynbuild.app${path}`), params, context: {} } as never)
        .catch((error: unknown) => error);

    const response = (await visit(
      { citySlug: 'hubli', localitySlug: 'vidyanagar' },
      '/properties/in/hubli/vidyanagar?ref=whatsapp',
    )) as Response;
    expect(response.status).toBe(301);
    expect(response.headers.get('Location')).toBe('/properties/in/hubballi/vidyanagar?ref=whatsapp');

    vi.mocked(fetchPlace).mockResolvedValue({ ...VIDYANAGAR, locality: null, localitySlug: null });
    const city = (await visit({ citySlug: 'hubli' }, '/properties/in/hubli')) as Response;
    expect(city.headers.get('Location')).toBe('/properties/in/hubballi');
  });

  it('answers 404 for a place with no page, instead of rendering an empty one', async () => {
    const { fetchPlace } = await import('../places.api');
    vi.mocked(fetchPlace).mockResolvedValue(null);

    const thrown = await placePage
      .loader({
        request: request('https://buynbuild.app/properties/in/hubballi/keshwapur'),
        params: { citySlug: 'hubballi', localitySlug: 'keshwapur' },
        context: {},
      } as never)
      .catch((error: unknown) => error);

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).status).toBe(404);
  });

  it('asks for the locality named in the URL, and gives the page its own address', async () => {
    const { fetchPlace } = await import('../places.api');
    vi.mocked(fetchPlace).mockResolvedValue(VIDYANAGAR);

    const data = await placePage.loader({
      request: request('https://buynbuild.app/properties/in/hubballi/vidyanagar?ref=whatsapp'),
      params: { citySlug: 'hubballi', localitySlug: 'vidyanagar' },
      context: {},
    } as never);

    expect(fetchPlace).toHaveBeenCalledWith('hubballi', 'vidyanagar', {});
    expect(data.canonicalUrl).toBe('https://buynbuild.app/properties/in/hubballi/vidyanagar');
  });

  it('describes itself with its own numbers', () => {
    const tags = placePage.meta({
      data: { place: VIDYANAGAR, canonicalUrl: 'https://buynbuild.app/properties/in/hubballi/vidyanagar' },
    } as never) as Array<{ title?: string; name?: string; content?: string; rel?: string }>;

    expect(tags.find((tag) => tag.title)?.title).toBe(
      'Property for sale and rent in Vidyanagar, Hubballi — Buy N Build',
    );
    const description = tags.find((tag) => tag.name === 'description')?.content ?? '';
    expect(description).toContain('4 properties in Vidyanagar, Hubballi');
    expect(description).toContain('3 for sale, 1 for rent');
    expect(description).toContain('₹5,200 per sq ft');
    expect(description).toContain('Gokul Road');
  });

  it('leaves the rate out of the description when there is no rate', () => {
    const tags = placePage.meta({
      data: {
        place: { ...VIDYANAGAR, medianPricePerSqftPaise: null },
        canonicalUrl: 'https://buynbuild.app/properties/in/hubballi/vidyanagar',
      },
    } as never) as Array<{ name?: string; content?: string }>;

    expect(tags.find((tag) => tag.name === 'description')?.content).not.toMatch(/per sq ft/);
  });
});

describe('a locality page in the browser', () => {
  function renderPlace(place: PlaceSummary) {
    render(
      <MemoryRouter>
        <placePage.PlacePage loaderData={{ place, canonicalUrl: 'https://x/' }} />
      </MemoryRouter>,
    );
  }

  it('names the place and links back up to its city', () => {
    renderPlace(VIDYANAGAR);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Property in Vidyanagar, Hubballi',
    );
    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(breadcrumb).getByRole('link', { name: 'Hubballi' })).toHaveAttribute(
      'href',
      '/properties/in/hubballi',
    );
  });

  it('shows the median it was sent, and nothing for the one it was not', () => {
    renderPlace(VIDYANAGAR);

    expect(screen.getByText('Median asking price')).toBeInTheDocument();
    expect(screen.queryByText('Median rent')).not.toBeInTheDocument();
  });

  it('shows no rate at all when the listings do not support one', () => {
    renderPlace({ ...VIDYANAGAR, medianPricePerSqftPaise: null });

    expect(screen.queryByText('Median asking price')).not.toBeInTheDocument();
  });

  it('links its neighbours, and the search with the place already chosen', () => {
    renderPlace(VIDYANAGAR);

    expect(screen.getByRole('link', { name: /Gokul Road/ })).toHaveAttribute(
      'href',
      '/properties/in/hubballi/gokul-road',
    );
    expect(screen.getByRole('link', { name: 'Search all 4 with filters' })).toHaveAttribute(
      'href',
      '/properties?city=Hubballi&q=Vidyanagar',
    );
  });

  it('shows the listings themselves', () => {
    renderPlace(VIDYANAGAR);

    expect(screen.getByText('3 BHK near Vidyanagar')).toBeInTheDocument();
  });
});

describe('the city index', () => {
  it('links every city with a page', () => {
    render(
      <MemoryRouter>
        <placesIndex.PlacesIndexPage
          loaderData={{
            cities: [{ name: 'Hubballi', slug: 'hubballi', total: 8 }],
            canonicalUrl: 'https://x/',
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /Hubballi/ })).toHaveAttribute(
      'href',
      '/properties/in/hubballi',
    );
  });

  it('offers a search when no city has a page yet', () => {
    render(
      <MemoryRouter>
        <placesIndex.PlacesIndexPage loaderData={{ cities: [], canonicalUrl: 'https://x/' }} />
      </MemoryRouter>,
    );

    expect(screen.getByText('No city has a page of its own yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Search properties' })).toHaveAttribute(
      'href',
      '/properties/search',
    );
  });

  it('asks to be listed only once it has a city', () => {
    const robotsOf = (cities: { name: string; slug: string; total: number }[]) =>
      (
        placesIndex.meta({ data: { cities, canonicalUrl: 'https://x/properties/in' } } as never) as {
          name?: string;
          content?: string;
        }[]
      ).find((tag) => tag.name === 'robots')?.content;

    expect(robotsOf([])).toBe('noindex, follow');
    expect(robotsOf([{ name: 'Hubballi', slug: 'hubballi', total: 8 }])).toBeUndefined();
  });
});
