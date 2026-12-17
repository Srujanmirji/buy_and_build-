import { describe, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { appRoutes } from './appRouter';
import { listingQueryFromParams } from '../features/properties/property-filters';

// The landing page also asks for the city's localities; these tests are about the list.
vi.mock('../features/properties/places.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../features/properties/places.api')>()),
  fetchPlace: vi.fn().mockResolvedValue(null),
  fetchPlaceCities: vi.fn().mockResolvedValue([]),
}));

vi.mock('../shared/api/listings-search.api', () => ({
  searchListings: vi.fn().mockResolvedValue({ items: [], total: 0 }),
  fetchPublicListing: vi.fn(),
  recordListingView: vi.fn(async () => undefined),
}));

const NOW = new Date(2026, 9, 15);
const query = (search: string) =>
  listingQueryFromParams(new URLSearchParams(search), 'Dharwad', NOW);

describe('home type in the URL', () => {
  test('narrows buy and rent to apartments or villas', () => {
    expect(query('type=apartment').propertyType).toBe('apartment');
    expect(query('tab=rent&type=villa').propertyType).toBe('villa');
    // Independent house, duplex and penthouse used to be dropped here.
    for (const type of ['independent_house', 'duplex', 'penthouse']) {
      expect(query(`type=${type}`).propertyType).toBe(type);
    }
  });

  test('cannot override the plots or commercial tab', () => {
    expect(query('tab=plots&type=villa').propertyType).toBe('plot,agricultural');
    expect(query('tab=commercial&type=apartment').propertyType).toBe(
      'commercial_office,commercial_shop,warehouse,industrial,hospitality,other_commercial',
    );
  });

  test('ignores a type the API does not know', () => {
    // It falls back to every home type, never to commercial or land.
    const types = query('type=castle').propertyType?.split(',');
    expect(types).toContain('apartment');
    expect(types).not.toContain('castle');
    expect(types).not.toContain('plot');
  });
});

describe('the properties section', () => {
  async function renderProperties() {
    render(
      <RouterProvider
        router={createMemoryRouter(appRoutes, { initialEntries: ['/properties'] })}
      />,
    );
    return screen.findByTestId('listings-empty');
  }

  test('has its own navigation instead of the marketplace header', async () => {
    await renderProperties();

    expect(screen.getByRole('button', { name: 'Open property navigation' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Materials', hidden: true })).not.toBeInTheDocument();
  });

  test('says there are no listings rather than showing samples', async () => {
    const empty = await renderProperties();

    expect(within(empty).getByText('No properties match this search yet.')).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.queryByText(/sample|demo inventory/i)).not.toBeInTheDocument();
  });
});
