import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { PropertiesPage } from '../routes/PropertiesPage';
import {
  apiFilters,
  filterStateFromParams,
  toggleBhk,
  type PropertyFilterState,
} from '../../../shared/lib/property-filters';

/**
 * The property filters: what the URL holds, what reaches the API, and that
 * every pill on the page actually changes the search.
 */
vi.mock('../../../shared/api/listings-search.api', () => ({ searchListings: vi.fn() }));

const NONE: PropertyFilterState = {
  bhk: '',
  furnishing: '',
  possession: '',
  parking: '',
  ownerOnly: false,
  verifiedOnly: false,
  posted: '',
  available: '',
  tenant: '',
  petsOnly: false,
  nonVegOnly: false,
  pgFor: '',
  foodOnly: false,
  sharing: '',
  minArea: '',
  maxArea: '',
  photosOnly: false,
  rentOut: false,
  bathrooms: '',
  facing: '',
  transaction: '',
  ownership: '',
  amenities: '',
  amenitiesAny: false,
  minFloor: '',
  maxFloor: '',
  age: '',
  reraOnly: false,
};
// A Thursday, mid-month — far from any month or year boundary.
const TODAY = new Date(2026, 9, 15);

describe('the filter state becomes API filters', () => {
  test('BHK choices toggle and stay sorted without repeats', () => {
    expect(toggleBhk('', '3')).toBe('3');
    expect(toggleBhk('3', '1')).toBe('1,3');
    expect(toggleBhk('1,3', '3')).toBe('1');
    expect(toggleBhk('1', '1')).toBe('');
  });

  test('nothing chosen sends nothing', () => {
    expect(Object.values(apiFilters(NONE, 'buy', TODAY)).every((v) => v === undefined)).toBe(true);
  });

  test('bedrooms and furnishing apply to homes, not to plots or shops', () => {
    const state = { ...NONE, bhk: '2,4', furnishing: 'semi_furnished' };

    expect(apiFilters(state, 'buy', TODAY)).toMatchObject({
      bedrooms: '2,4',
      furnishing: 'semi_furnished',
    });
    expect(apiFilters(state, 'plots', TODAY).bedrooms).toBeUndefined();
    expect(apiFilters(state, 'commercial', TODAY).furnishing).toBeUndefined();
  });

  test('possession is for buying; availability is for renting', () => {
    const state = { ...NONE, possession: 'ready', available: '15' };

    expect(apiFilters(state, 'buy', TODAY)).toMatchObject({ possession: 'ready', availableBy: undefined });
    expect(apiFilters(state, 'rent', TODAY)).toMatchObject({
      possession: undefined,
      availableBy: '2026-10-30',
    });
  });

  test('"available now" means today, in the viewer\'s own calendar', () => {
    expect(apiFilters({ ...NONE, available: 'now' }, 'rent', TODAY).availableBy).toBe('2026-10-15');
    expect(apiFilters({ ...NONE, available: '30' }, 'rent', new Date(2026, 11, 20)).availableBy).toBe(
      '2027-01-19',
    );
  });

  test('a junk availability value in a shared link sends no date', () => {
    expect(apiFilters({ ...NONE, available: 'soon' }, 'rent', TODAY).availableBy).toBeUndefined();
  });

  test('parking applies everywhere but plots', () => {
    const state = { ...NONE, parking: 'four_wheeler' };

    expect(apiFilters(state, 'rent', TODAY).parking).toBe('four_wheeler');
    expect(apiFilters(state, 'commercial', TODAY).parking).toBe('four_wheeler');
    expect(apiFilters(state, 'plots', TODAY).parking).toBeUndefined();
  });

  test('owner-only and verified apply on every tab', () => {
    const state = { ...NONE, ownerOnly: true, verifiedOnly: true };

    for (const tab of ['buy', 'rent', 'commercial', 'plots'] as const) {
      expect(apiFilters(state, tab, TODAY)).toMatchObject({ listedBy: 'owner', verified: 'true' });
    }
  });

  test('seller-badge choices reach the API in its own words, and nothing else does', () => {
    const state = { ...NONE, posted: 'any_agent,owner' };
    expect(apiFilters(state, 'rent', TODAY).postedBy).toBe('agent,owner_unverified');
    expect(apiFilters(NONE, 'rent', TODAY).postedBy).toBeUndefined();
    expect(filterStateFromParams(new URLSearchParams('posted=owner,admin,any_agent')).posted).toBe('owner,any_agent');
    // Old links: `agent` alone meant agents; beside both verified words it was "verified only".
    expect(filterStateFromParams(new URLSearchParams('posted=agent')).posted).toBe('any_agent');
    expect(filterStateFromParams(new URLSearchParams('posted=verified_owner,bnb_agent,agent')).posted).toBe(
      'verified_owner,bnb_agent',
    );
    // All four ticked was not "verified only": agents stay.
    expect(filterStateFromParams(new URLSearchParams('posted=owner,verified_owner,bnb_agent,agent')).posted).toBe(
      'owner,verified_owner,bnb_agent,any_agent',
    );
    expect(apiFilters({ ...NONE, posted: 'verified_owner' }, 'buy', TODAY).postedBy).toBe('owner_verified');
  });
});

function ShowSearch() {
  return <output data-testid="url">{useLocation().search}</output>;
}

async function renderPage(entry = '/properties') {
  const { searchListings } = await import('../../../shared/api/listings-search.api');
  vi.mocked(searchListings).mockResolvedValue({ items: [], total: 0 });
  render(
    <MemoryRouter initialEntries={[entry]}>
      <PropertiesPage />
      <ShowSearch />
    </MemoryRouter>,
  );
  await waitFor(() => expect(searchListings).toHaveBeenCalled());
  return vi.mocked(searchListings);
}

const lastSearch = (mock: Awaited<ReturnType<typeof renderPage>>) =>
  mock.mock.calls[mock.mock.calls.length - 1]?.[0];

describe('area and photo filters', () => {
  test('area bounds reach the API in sq ft on every tab but PG, which rents a bed', () => {
    const state = { ...NONE, minArea: '750', maxArea: '1500' };
    expect(apiFilters(state, 'buy', TODAY)).toMatchObject({ minAreaSqft: 750, maxAreaSqft: 1500 });
    expect(apiFilters(state, 'plots', TODAY)).toMatchObject({ minAreaSqft: 750, maxAreaSqft: 1500 });
    expect(apiFilters(state, 'pg', TODAY).minAreaSqft).toBeUndefined();
  });

  test('"with photos" applies everywhere', () => {
    expect(apiFilters({ ...NONE, photosOnly: true }, 'pg', TODAY).hasPhotos).toBe('true');
  });

  test('only offered sizes are read from the URL', () => {
    const state = filterStateFromParams(new URLSearchParams('minarea=1000&maxarea=123&photos=1'));
    expect(state).toMatchObject({ minArea: '1000', maxArea: '', photosOnly: true });
  });
});

describe('house-rule filters', () => {
  test('reach the API on the rent tab', () => {
    expect(apiFilters({ ...NONE, tenant: 'bachelor_women', petsOnly: true, nonVegOnly: true }, 'rent', TODAY)).toMatchObject({
      tenant: 'bachelor_women',
      pets: 'true',
      nonVeg: 'true',
    });
  });

  test('are ignored anywhere but rent, so a shared link cannot empty Buy', () => {
    const filters = apiFilters({ ...NONE, tenant: 'family', petsOnly: true }, 'buy', TODAY);
    expect(filters.tenant).toBeUndefined();
    expect(filters.pets).toBeUndefined();
  });

  test('are read from the URL, and an unknown tenant kind is dropped', () => {
    expect(filterStateFromParams(new URLSearchParams('tenant=family&pets=1&nonveg=1'))).toMatchObject({
      tenant: 'family',
      petsOnly: true,
      nonVegOnly: true,
    });
    expect(filterStateFromParams(new URLSearchParams('tenant=anyone-else')).tenant).toBe('');
  });
});

describe('the filter bar on the page', () => {
  beforeEach(() => vi.clearAllMocks());

  test('every pill changes the search, and says whether it is on', async () => {
    const user = userEvent.setup();
    const search = await renderPage();

    const twoBhk = screen.getByRole('button', { name: '2 BHK' });
    expect(twoBhk).toHaveAttribute('aria-pressed', 'false');

    await user.click(twoBhk);
    await waitFor(() => expect(lastSearch(search)).toMatchObject({ bedrooms: '2' }));
    expect(twoBhk).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: '4+ BHK' }));
    await waitFor(() => expect(lastSearch(search)).toMatchObject({ bedrooms: '2,4' }));

    await user.click(screen.getByRole('button', { name: 'Ready to move' }));
    await waitFor(() => expect(lastSearch(search)).toMatchObject({ possession: 'ready' }));

    await user.click(screen.getByRole('button', { name: 'Owner listings' }));
    await waitFor(() => expect(lastSearch(search)).toMatchObject({ listedBy: 'owner' }));

    await user.click(screen.getByRole('button', { name: 'Verified' }));
    await waitFor(() => expect(lastSearch(search)).toMatchObject({ verified: 'true' }));

    await user.selectOptions(screen.getByRole('combobox', { name: 'Furnishing' }), 'fully_furnished');
    await waitFor(() => expect(lastSearch(search)).toMatchObject({ furnishing: 'fully_furnished' }));

    await user.click(screen.getByRole('button', { name: '1 RK' }));
    await waitFor(() => expect(lastSearch(search)).toMatchObject({ bedrooms: '0,2,4' }));

    await user.click(screen.getByRole('button', { name: 'Car parking' }));
    await waitFor(() => expect(lastSearch(search)).toMatchObject({ parking: 'four_wheeler' }));
  });

  test('several localities, separated by commas, go to the search as typed', async () => {
    const user = userEvent.setup();
    const search = await renderPage();

    await user.type(
      screen.getByRole('searchbox', { name: /Up to 3 localities/ }),
      'Vidyanagar, Gokul Road{Enter}',
    );

    await waitFor(() => expect(lastSearch(search)).toMatchObject({ q: 'Vidyanagar, Gokul Road' }));
    expect(new URLSearchParams(screen.getByTestId('url').textContent ?? '').get('q')).toBe(
      'Vidyanagar, Gokul Road',
    );
  });

  test('filters live in the URL, so a filtered page can be shared', async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.click(screen.getByRole('button', { name: '3 BHK' }));
    await user.click(screen.getByRole('button', { name: 'Owner listings' }));

    await waitFor(() => {
      const params = new URLSearchParams(screen.getByTestId('url').textContent ?? '');
      expect(params.get('bhk')).toBe('3');
      expect(params.get('owner')).toBe('1');
    });
  });

  test('a shared link opens with its filters already on', async () => {
    const search = await renderPage('/properties?bhk=2&verified=1');

    expect(screen.getByRole('button', { name: '2 BHK' })).toHaveAttribute('aria-pressed', 'true');
    expect(lastSearch(search)).toMatchObject({ bedrooms: '2', verified: 'true' });
  });

  test('the rent tab offers availability instead of possession', async () => {
    await renderPage('/properties?tab=rent');

    expect(screen.getByRole('button', { name: 'Available now' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ready to move' })).not.toBeInTheDocument();
  });

  test('the plots tab has no bedroom or furnishing filters', async () => {
    await renderPage('/properties?tab=plots');

    expect(screen.queryByRole('button', { name: '2 BHK' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Furnishing' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Car parking' })).not.toBeInTheDocument();
  });

  test('clear filters turns everything off at once', async () => {
    const user = userEvent.setup();
    const search = await renderPage('/properties?bhk=2,3&owner=1&possession=ready');

    // Two BHKs, owner and possession: four filters, counted where a phone
    // user sees them before scrolling.
    expect(screen.getByRole('button', { name: 'Clear filters (4)' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Clear filters/ }));

    await waitFor(() => {
      const sent = lastSearch(search) ?? {};
      expect(sent).not.toHaveProperty('bedrooms');
      expect(sent).not.toHaveProperty('listedBy');
      expect(sent).not.toHaveProperty('possession');
    });
    expect(screen.getByTestId('url').textContent).toBe('');
    expect(screen.queryByRole('button', { name: /Clear filters/ })).not.toBeInTheDocument();
  });

  test('clear filters also unticks who posted it', async () => {
    const user = userEvent.setup();
    const search = await renderPage('/properties?posted=verified_owner,bnb_agent');

    await user.click(screen.getByRole('button', { name: 'Clear filters (2)' }));

    await waitFor(() => expect(lastSearch(search) ?? {}).not.toHaveProperty('postedBy'));
    expect(screen.getByTestId('url').textContent).toBe('');
    expect(screen.queryByRole('button', { name: /Clear filters/ })).not.toBeInTheDocument();
  });

  test('there is no Map button that does nothing', async () => {
    await renderPage();

    expect(screen.queryByRole('button', { name: /map/i })).not.toBeInTheDocument();
  });
});
