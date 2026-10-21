import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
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

function renderFor(city: string) {
  render(
    <MemoryRouter>
      <PropertyDiscovery city={city} />
    </MemoryRouter>,
  );
}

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

  test('a city with no locality pages says so, and invents none', async () => {
    vi.mocked(fetchPlace).mockResolvedValue(null);
    renderFor('Hyderabad');

    expect(await screen.findByText(/No locality in Hyderabad has enough listings/)).toBeInTheDocument();
    expect(screen.queryByText('Gachibowli')).not.toBeInTheDocument();
  });

  test('a failed load says so instead of showing an empty city', async () => {
    vi.mocked(fetchPlace).mockRejectedValue(new Error('offline'));
    renderFor('Hubballi');
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load localities');
  });
});
