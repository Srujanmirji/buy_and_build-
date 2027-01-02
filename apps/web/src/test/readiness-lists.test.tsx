import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { SavedSearch } from '@buybuild/contracts/types';
import { PropertySearchPage } from '../features/properties/routes/PropertySearchPage';
import { MaterialsPage } from '../features/materials/routes/MaterialsPage';
import { ServicesPage } from '../features/services/routes/ServicesPage';
import * as listings from '../shared/api/listings-search.api';
import * as saved from '../shared/api/saved-searches.api';
import * as shortlist from '../shared/api/shortlist.api';
import * as orders from '../shared/api/orders.api';
import * as market from '../shared/api/marketplace.api';
import * as providers from '../features/services/providers-search.api';
import { clearSession } from '../shared/stores/session.store';
import { signInAsBuyer } from './sessionTestUtils';

beforeEach(() => {
  clearSession();
  window.localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  clearSession();
});

const renderAt = (url: string, page: React.ReactNode) =>
  render(<MemoryRouter initialEntries={[url]}>{page}</MemoryRouter>);

describe('saving a search: the result is on screen', () => {
  const created: SavedSearch = {
    id: 'saved-1',
    label: 'Mine',
    url: '/properties/search?city=Hubballi',
    createdAt: '2026-12-01T00:00:00.000Z',
  };
  const save = () => screen.getByRole('button', { name: /Save search/ });

  beforeEach(() => {
    vi.spyOn(listings, 'searchListings').mockResolvedValue({ items: [], total: 0 });
    vi.spyOn(shortlist, 'fetchShortlist').mockResolvedValue({ items: [] } as never);
  });
  const renderSearch = () => renderAt('/properties/search?city=Hubballi', <PropertySearchPage />);

  test('a search stored with its marks encoded reads as saved', async () => {
    signInAsBuyer();
    const url = '/properties/search?city=Hubballi&q=a%2A';
    vi.spyOn(saved, 'fetchSavedSearches').mockResolvedValue([{ ...created, url }]);
    renderAt('/properties/search?city=Hubballi&q=a*', <PropertySearchPage />);

    expect(await screen.findByRole('button', { name: /Search saved/ })).toBeInTheDocument();
  });

  test('signed out, the note can be seen, and goes when the search is removed', async () => {
    const user = userEvent.setup();
    renderSearch();
    await user.click(save());
    const note = screen.getByText('Saved in this browser. Sign in to be told about new matches.');
    expect(note.closest('.sr-only')).toBeNull();

    await user.click(screen.getByRole('button', { name: /Search saved/ }));
    expect(screen.queryByText(/Saved in this browser/)).not.toBeInTheDocument();
  });

  test('a refusal is a visible alert', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    const read = vi.spyOn(saved, 'fetchSavedSearches').mockResolvedValue([]);
    vi.spyOn(saved, 'saveSearch').mockRejectedValue(new Error('You can keep at most 20 searches.'));
    renderSearch();
    await waitFor(() => expect(read).toHaveBeenCalled());
    await user.click(save());

    const alert = await screen.findByText('You can keep at most 20 searches.');
    expect(alert.closest('[role="alert"]')).not.toBeNull();
    expect(alert.closest('.sr-only')).toBeNull();
  });

  test('signed in with the account list unread, nothing is kept in the browser', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(saved, 'fetchSavedSearches').mockRejectedValue(new Error('Could not load your saved searches.'));
    const create = vi.spyOn(saved, 'saveSearch');
    renderSearch();
    await user.click(save());

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your saved searches.');
    expect(save()).toHaveAttribute('aria-pressed', 'false');
    expect(JSON.stringify(window.localStorage)).not.toContain('/properties/search');
    expect(create).not.toHaveBeenCalled();
  });

  test('a second read that works saves to the account', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(saved, 'fetchSavedSearches')
      .mockRejectedValueOnce(new Error('Could not load your saved searches.'))
      .mockResolvedValue([]);
    const create = vi.spyOn(saved, 'saveSearch').mockResolvedValue(created);
    renderSearch();
    await user.click(save());

    expect(await screen.findByRole('button', { name: /Search saved/ })).toBeInTheDocument();
    expect(create).toHaveBeenCalledTimes(1);
  });

  /** A promise the test settles when it likes. */
  function held<T>() {
    let resolve = (_value: T) => {};
    let reject = (_cause: Error) => {};
    const promise = new Promise<T>((yes, no) => {
      resolve = yes;
      reject = no;
    });
    return { promise, resolve, reject };
  }

  test.each([
    ['answers', (read: ReturnType<typeof held<SavedSearch[]>>) => read.resolve([])],
    ['fails', (read: ReturnType<typeof held<SavedSearch[]>>) => read.reject(new Error('late'))],
  ])('a first read that %s after the save does not undo it', async (_name, settle) => {
    const user = userEvent.setup();
    signInAsBuyer();
    const first = held<SavedSearch[]>();
    vi.spyOn(saved, 'fetchSavedSearches').mockReturnValueOnce(first.promise).mockResolvedValue([]);
    vi.spyOn(saved, 'saveSearch').mockResolvedValue(created);
    renderSearch();
    await user.click(save());
    await screen.findByRole('button', { name: /Search saved/ });

    await act(async () => settle(first));

    expect(screen.getByRole('button', { name: /Search saved/ })).toBeInTheDocument();
  });

  test.each([
    ['succeeds', (write: ReturnType<typeof held<SavedSearch>>) => write.resolve(created)],
    ['fails', (write: ReturnType<typeof held<SavedSearch>>) => write.reject(new Error('Too late.'))],
  ])('a save that %s after the search changed says nothing about the new one', async (_name, settle) => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(saved, 'fetchSavedSearches').mockResolvedValue([]);
    const write = held<SavedSearch>();
    const create = vi.spyOn(saved, 'saveSearch').mockReturnValue(write.promise);
    renderSearch();
    await user.click(save());
    await waitFor(() => expect(create).toHaveBeenCalled());

    await user.selectOptions(screen.getByLabelText('Sort by'), 'PriceLowHigh');
    await act(async () => settle(write));

    expect(screen.queryByText(/We will tell you|Too late/)).not.toBeInTheDocument();
  });

  test('a second read that finds it already saved neither saves nor deletes', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(saved, 'fetchSavedSearches')
      .mockRejectedValueOnce(new Error('Could not load your saved searches.'))
      .mockResolvedValue([created]);
    const create = vi.spyOn(saved, 'saveSearch');
    const remove = vi.spyOn(saved, 'deleteSavedSearch');
    renderSearch();
    await user.click(save());

    expect(await screen.findByRole('button', { name: /Search saved/ })).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});

describe('a materials list that failed to load', () => {
  beforeEach(() => {
    vi.spyOn(orders, 'fetchCatalogueFacets').mockRejectedValue(new Error('No filters.'));
    vi.spyOn(market, 'fetchSellersNearby').mockResolvedValue({ items: [] } as never);
    vi.spyOn(orders, 'fetchCataloguePage')
      .mockRejectedValueOnce(new Error('Could not load the materials catalogue.'))
      .mockResolvedValue({ items: [], total: 0, cardTotal: 0 });
  });

  test('claims no count, and loads again on request', async () => {
    const user = userEvent.setup();
    renderAt('/materials?view=all', <MaterialsPage />);
    const error = await screen.findByTestId('catalogue-error');
    expect(screen.queryByText(/\b0 products\b/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Showing 0/)).not.toBeInTheDocument();

    const retry = [...error.querySelectorAll('button')].find((b) => b.textContent === 'Try again');
    expect(retry).toBeDefined();
    await user.click(retry!);
    expect(await screen.findByText('No Construction Materials Found')).toBeInTheDocument();
    expect(screen.queryByTestId('catalogue-error')).not.toBeInTheDocument();
  });

  test('offers the same retry among the featured products', async () => {
    const user = userEvent.setup();
    renderAt('/materials', <MaterialsPage />);
    await screen.findByText('Could not load the materials catalogue.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/No products to show for this pincode yet/)).toBeInTheDocument();
  });
});

describe('a filtered services list with nobody in it', () => {
  test('gives no advice that cannot work, and invites a business to list', async () => {
    vi.spyOn(providers, 'searchProviders').mockResolvedValue({ items: [], total: 0 });
    renderAt('/services?city=Dharwad&category=plumbers&rating=4', <ServicesPage />);

    await screen.findByText('No providers match these filters.');
    expect(screen.queryByText(/Try another location/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'List your business' })).toHaveAttribute(
      'href',
      '/services/list-your-business',
    );
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
  });
});
