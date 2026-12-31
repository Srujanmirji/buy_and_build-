import { describe, test, expect, vi, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { PlaceSummary } from '@buybuild/contracts/types';
import { PropertyDiscovery } from '../components/PropertyDiscovery';
import { fetchPlace, placeSlug } from '../places.api';

/**
 * The "Explore localities" shortcuts come from the places API — localities
 * with real listings — not from a list typed into the page.
 */
vi.mock('../places.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../places.api')>()),
  fetchPlace: vi.fn(),
}));

const HUBBALLI = {
  city: 'Hubballi',
  citySlug: 'hubballi',
  localities: [
    { name: 'Gokul Road', slug: 'gokul-road', total: 4 },
    { name: 'Vidyanagar', slug: 'vidyanagar', total: 1 },
  ],
} as unknown as PlaceSummary;

const discoveryFor = (city: string) => (
  <MemoryRouter>
    <PropertyDiscovery city={city} />
  </MemoryRouter>
);
const renderFor = (city: string) => render(discoveryFor(city));

describe('a city without a page', () => {
  test('is asked for as an ordinary answer, so nothing fails in the console', async () => {
    const { fetchPlace: realFetchPlace } =
      await vi.importActual<typeof import('../places.api')>('../places.api');
    const empty = {
      city: 'dharwad', citySlug: 'dharwad', locality: null, localitySlug: null, total: 0, saleCount: 0,
      rentCount: 0, medianPricePerSqftPaise: null, medianMonthlyRentPaise: null, listings: [], localities: [],
    };
    const request = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(empty));

    expect(await realFetchPlace('dharwad')).toBeNull();
    expect(String(request.mock.calls[0]![0])).toMatch(/\/v1\/listings\/places\/dharwad\?ifMissing=empty$/);

    // "ಹುಬ್ಬಳ್ಳಿ" has no address of its own, and there is nothing to ask for.
    expect(await realFetchPlace('')).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
    request.mockRestore();
  });
});

describe('locality shortcuts', () => {
  beforeEach(() => {
    vi.mocked(fetchPlace).mockReset();
  });

  test('slugs match the API: "Delhi NCR" is delhi-ncr', () => {
    expect(placeSlug(' Delhi NCR ')).toBe('delhi-ncr');
    expect(placeSlug('Hubballi-Dharwad')).toBe('hubballi-dharwad');
  });

  test('shows the localities that have pages, linked to them, with counts', async () => {
    vi.mocked(fetchPlace).mockResolvedValue(HUBBALLI);
    renderFor('Hubballi');

    const gokul = await screen.findByRole('link', { name: /Gokul Road/ });
    expect(gokul).toHaveAttribute('href', '/properties/in/hubballi/gokul-road');
    expect(gokul).toHaveTextContent('4 listings');
    expect(screen.getByRole('link', { name: /Vidyanagar/ })).toHaveTextContent('1 listing');
    expect(fetchPlace).toHaveBeenCalledWith('hubballi');
  });

  test('an old spelling links straight to the address the city uses', async () => {
    vi.mocked(fetchPlace).mockResolvedValue(HUBBALLI);
    renderFor('Hubli');

    expect(await screen.findByRole('link', { name: /Gokul Road/ })).toHaveAttribute(
      'href',
      '/properties/in/hubballi/gokul-road',
    );
  });

  test('a city with no locality pages has no localities section', async () => {
    vi.mocked(fetchPlace).mockResolvedValue(null);
    renderFor('Hyderabad');

    // The answer has arrived and been drawn, not just asked for.
    await act(async () => {});
    expect(fetchPlace).toHaveBeenCalledWith('hyderabad');
    expect(screen.queryByRole('heading', { name: /localities/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Gachibowli')).not.toBeInTheDocument();
  });

  test('the section comes back for a city that has localities', async () => {
    vi.mocked(fetchPlace).mockImplementation(async (slug) => (slug === 'hubballi' ? HUBBALLI : null));
    const { rerender } = renderFor('Hyderabad');
    await act(async () => {});
    rerender(discoveryFor('Hubballi'));

    expect(await screen.findByRole('heading', { name: 'Explore localities in Hubballi' })).toBeInTheDocument();
  });

  test('the page offers nothing that is not there yet', () => {
    vi.mocked(fetchPlace).mockResolvedValue(null);
    const { container } = renderFor('Hubballi');

    expect(container).not.toHaveTextContent(/not available yet|on its way|articles/i);
  });

  test('a failed load says so instead of showing an empty city', async () => {
    vi.mocked(fetchPlace).mockRejectedValue(new Error('offline'));
    renderFor('Hubballi');
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load localities');
  });
});
