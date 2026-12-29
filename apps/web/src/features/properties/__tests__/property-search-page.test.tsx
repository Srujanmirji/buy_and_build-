import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import type { PublicListing, SavedSearch } from '@buybuild/contracts/types';
import { PropertySearchPage } from '../routes/PropertySearchPage';
import * as search from '../../../shared/api/listings-search.api';
import * as saved from '../../../shared/api/saved-searches.api';
import * as shortlist from '../../../shared/api/shortlist.api';
import { clearSession } from '../../../shared/stores/session.store';
import { signInAsBuyer } from '../../../test/sessionTestUtils';

/**
 * The search page as a buyer uses it: the address bar holds the filters, the
 * results follow it, and a search can be kept. The API is mocked at its module
 * boundary; everything above it is real.
 */
const listing = (code: string, title: string): PublicListing => ({
  id: `id-${code}`,
  listingCode: code,
  title,
  purpose: 'sale',
  propertyType: 'apartment',
  localityPublic: 'Gokul Road',
  city: 'Hubballi',
  state: 'Karnataka',
  bedrooms: 3,
  bathrooms: 2,
  builtUpAreaSqft: 1450,
  salePricePaise: 7_500_000_00,
  isVerified: true,
  isAvailable: true,
  publishedAt: '2026-08-17T12:00:00.000Z',
});

const FIRST = listing('PROP-2026-000001', 'First flat in Gokul Road');
const SECOND = listing('PROP-2026-000002', 'Second flat in Gokul Road');

function LocationProbe() {
  const location = useLocation();
  return <output aria-label="Address">{`${location.pathname}${location.search}`}</output>;
}

function renderSearch(url = '/properties/search?city=Hubballi') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <PropertySearchPage />
      <LocationProbe />
    </MemoryRouter>,
  );
}

const lastQuery = () => vi.mocked(search.searchListings).mock.lastCall?.[0];

beforeEach(() => {
  clearSession();
  window.localStorage.clear();
  vi.spyOn(search, 'searchListings').mockResolvedValue({ items: [FIRST, SECOND], total: 2 });
  vi.spyOn(shortlist, 'fetchShortlist').mockResolvedValue({ items: [] } as never);
  vi.spyOn(saved, 'fetchSavedSearches').mockResolvedValue([]);
});
afterEach(() => {
  vi.restoreAllMocks();
  clearSession();
});

describe('the search page: results and URL state', () => {
  test('asks for the city in the address and lists what comes back, in order', async () => {
    renderSearch();

    expect(await screen.findByRole('heading', { level: 1, name: 'Properties for sale in Hubballi' })).toBeInTheDocument();
    expect(await screen.findByText('Showing 2 listings')).toBeInTheDocument();
    expect(lastQuery()).toMatchObject({ city: 'Hubballi', purpose: 'sale', limit: 24, offset: 0 });

    const titles = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent ?? '');
    expect(titles.indexOf(FIRST.title)).toBeGreaterThanOrEqual(0);
    expect(titles.indexOf(FIRST.title)).toBeLessThan(titles.indexOf(SECOND.title));
  });

  test('loads the photos of the first three results at once and the rest on scroll', async () => {
    const items = [1, 2, 3, 4].map((n) => ({
      ...listing(`PROP-2026-00000${n}`, `Flat ${n}`),
      coverImageUrl: `/v1/listings/photos/00000000-0000-4000-8000-00000000000${n}`,
    }));
    vi.mocked(search.searchListings).mockResolvedValue({ items, total: 4 });
    const { container } = renderSearch();
    await screen.findByText('Showing 4 listings');

    const photos = [...container.querySelectorAll('.property-row-photo img')];
    expect(photos.map((photo) => photo.getAttribute('loading'))).toEqual(['eager', 'eager', 'eager', 'lazy']);
  });

  test('reads the rent tab and the page number from the address', async () => {
    vi.mocked(search.searchListings).mockResolvedValue({ items: [FIRST], total: 60 });
    renderSearch('/properties/search?city=Hubballi&tab=rent&page=2');

    expect(await screen.findByRole('heading', { level: 1, name: 'Properties to rent in Hubballi' })).toBeInTheDocument();
    expect(await screen.findByText('Showing 25–25 of 60 listings')).toBeInTheDocument();
    expect(lastQuery()).toMatchObject({ purpose: 'rent', offset: 24 });
  });

  test('choosing a property type puts it in the address and searches again', async () => {
    const user = userEvent.setup();
    renderSearch('/properties/search?city=Hubballi&page=3');
    await screen.findByText('Showing 2 listings');

    // The sidebar has a group of the same name; these are the chips above the results.
    const results = within(screen.getByRole('region', { name: 'Properties for sale in Hubballi' }));
    const types = within(results.getByRole('group', { name: 'Property type' }));
    expect(types.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    const [firstChoice] = types.getAllByRole('button').filter((button) => button.textContent !== 'All');
    await user.click(firstChoice!);

    await waitFor(() => expect(firstChoice).toHaveAttribute('aria-pressed', 'true'));
    const address = screen.getByLabelText('Address').textContent ?? '';
    expect(address).toMatch(/type=/);
    expect(address).not.toMatch(/page=/);
    await waitFor(() => expect(lastQuery()?.propertyType).toBeTruthy());
  });

  test('sorting by price puts the order in the address and in the next search', async () => {
    const user = userEvent.setup();
    renderSearch();
    await screen.findByText('Showing 2 listings');

    await user.selectOptions(screen.getByRole('combobox', { name: /Sort by/ }), 'Price: low to high');

    expect(screen.getByLabelText('Address').textContent).toContain('sort=PriceLowHigh');
    await waitFor(() => expect(lastQuery()?.sort).toBeTruthy());
  });

  test('says so, and offers a way out, when nothing matches', async () => {
    vi.mocked(search.searchListings).mockResolvedValue({ items: [], total: 0 });
    renderSearch('/properties/search?city=Hubballi&type=apartment');

    expect(await screen.findByRole('heading', { name: 'No properties match this search yet.' })).toBeInTheDocument();
    expect(screen.getByText('No published listings match')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Clear filters/ })).toHaveAttribute('href', expect.stringContaining('/properties/search'));
  });

  test('offers posting a requirement when nothing matches and no filter is set', async () => {
    vi.mocked(search.searchListings).mockResolvedValue({ items: [], total: 0 });
    renderSearch('/properties/search?city=Hubballi&tab=rent&sort=PriceLowHigh');

    expect(await screen.findByRole('link', { name: /Post a requirement/ })).toHaveAttribute(
      'href',
      '/properties/requirements/new',
    );
    expect(screen.queryByRole('link', { name: /Clear filters/ })).not.toBeInTheDocument();
  });

  test('shows the failure, and a retry that asks again and recovers', async () => {
    const user = userEvent.setup();
    vi.mocked(search.searchListings).mockRejectedValueOnce(new Error('The listing service is down.'));
    renderSearch();

    expect(await screen.findByRole('alert')).toHaveTextContent('The listing service is down.');
    expect(screen.queryByText(FIRST.title)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText(FIRST.title)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('the search page: saving a search', () => {
  test('signed out, keeps it in this browser and says so', async () => {
    const user = userEvent.setup();
    renderSearch();
    await screen.findByText('Showing 2 listings');

    const button = screen.getByRole('button', { name: /Save search/ });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    await user.click(button);

    expect(await screen.findByRole('button', { name: /Search saved/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Saved in this browser. Sign in to be told about new matches.')).toBeInTheDocument();
    expect(saved.fetchSavedSearches).not.toHaveBeenCalled();
  });

  test('signed in, saves it to the account with the address and what it searches for', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    const created: SavedSearch = {
      id: 'saved-1',
      label: 'Properties for sale in Hubballi',
      url: '/properties/search?city=Hubballi',
      createdAt: '2026-12-10T00:00:00.000Z',
    };
    const save = vi.spyOn(saved, 'saveSearch').mockResolvedValue(created);
    renderSearch();
    await screen.findByText('Showing 2 listings');
    await waitFor(() => expect(saved.fetchSavedSearches).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: /Save search/ }));

    expect(await screen.findByRole('button', { name: /Search saved/ })).toBeInTheDocument();
    expect(save).toHaveBeenCalledTimes(1);
    const sent = save.mock.calls[0]![0];
    expect(sent).toMatchObject({ label: 'Properties for sale in Hubballi', url: '/properties/search?city=Hubballi' });
    expect(sent.query).toMatchObject({ city: 'Hubballi', purpose: 'sale' });
    // Paging and order are not part of what an alert runs.
    expect(sent.query).not.toHaveProperty('limit');
    expect(sent.query).not.toHaveProperty('offset');
    expect(screen.getByText(/We will tell you when new homes match/)).toBeInTheDocument();
  });

  test('signed in, an already-saved search shows as saved and a second press deletes it', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.mocked(saved.fetchSavedSearches).mockResolvedValue([
      { id: 'saved-9', label: 'Mine', url: '/properties/search?city=Hubballi', createdAt: '2026-12-01T00:00:00.000Z' },
    ]);
    const remove = vi.spyOn(saved, 'deleteSavedSearch').mockResolvedValue();
    renderSearch();

    const savedButton = await screen.findByRole('button', { name: /Search saved/ });
    expect(savedButton).toHaveAttribute('aria-pressed', 'true');
    await user.click(savedButton);

    expect(await screen.findByRole('button', { name: /Save search/ })).toHaveAttribute('aria-pressed', 'false');
    expect(remove).toHaveBeenCalledWith('saved-9');
  });

  test('signed in, a refusal is shown and the search stays unsaved', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(saved, 'saveSearch').mockRejectedValue(new Error('You can keep at most 20 searches.'));
    renderSearch();
    await screen.findByText('Showing 2 listings');
    await waitFor(() => expect(saved.fetchSavedSearches).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: /Save search/ }));

    expect(await screen.findByText('You can keep at most 20 searches.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Save search/ })).toHaveAttribute('aria-pressed', 'false');
  });
});
