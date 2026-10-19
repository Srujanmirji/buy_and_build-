import { describe, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { appRoutes } from './appRouter';
import { listingQueryFromParams } from '../features/properties/propertyFilters';

vi.mock('../features/properties/listings.search', () => ({
  searchListings: vi.fn().mockResolvedValue({ items: [], total: 0 }),
  fetchPublicListing: vi.fn(),
}));

const NOW = new Date(2026, 9, 15);
const query = (search: string) =>
  listingQueryFromParams(new URLSearchParams(search), 'Dharwad', NOW);

describe('home type in the URL', () => {
  test('narrows buy and rent to apartments or villas', () => {
    expect(query('type=apartment').propertyType).toBe('apartment');
    expect(query('tab=rent&type=villa').propertyType).toBe('villa');
  });

  test('cannot override the plots or commercial tab', () => {
    expect(query('tab=plots&type=villa').propertyType).toBe('plot');
    expect(query('tab=commercial&type=apartment').propertyType).toBe('commercial_office');
  });

  test('ignores a type the API does not know', () => {
    expect(query('type=castle').propertyType).toBeUndefined();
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
