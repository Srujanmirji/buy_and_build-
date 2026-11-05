import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import * as api from '../../../shared/api/saved-searches.api';
import { SavedSearches } from '../components/SavedSearches';

const SEARCH = {
  id: '11111111-1111-4111-8111-111111111111',
  label: 'Properties to rent in Dharwad',
  url: '/properties/search?city=Dharwad&tab=rent',
  createdAt: '2026-11-03T10:00:00.000Z',
};

afterEach(() => vi.restoreAllMocks());

function renderPage() {
  return render(
    <MemoryRouter>
      <SavedSearches />
    </MemoryRouter>,
  );
}

describe('saved searches in the account', () => {
  it('opens each with its filters, and removes one', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'fetchSavedSearches').mockResolvedValue([SEARCH]);
    const remove = vi.spyOn(api, 'deleteSavedSearch').mockResolvedValue();
    renderPage();

    expect(await screen.findByRole('link', { name: SEARCH.label })).toHaveAttribute('href', SEARCH.url);
    await user.click(screen.getByRole('button', { name: `Remove saved search: ${SEARCH.label}` }));

    expect(remove).toHaveBeenCalledWith(SEARCH.id);
    expect(await screen.findByText('No saved searches yet.')).toBeInTheDocument();
  });

  it('says so and offers a retry when loading fails', async () => {
    vi.spyOn(api, 'fetchSavedSearches').mockRejectedValue(new Error('Could not load your saved searches.'));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your saved searches.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('saving a search', () => {
  it('sends only filled-in filters, as text', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(SEARCH), { status: 201, headers: { 'Content-Type': 'application/json' } }),
    );

    await api.saveSearch({ label: SEARCH.label, url: SEARCH.url, query: { city: 'Dharwad', bedrooms: '2', minPricePaise: 500000, q: '', furnishing: undefined } });

    const body = JSON.parse(String((fetchSpy.mock.calls[0]?.[1] as RequestInit).body));
    expect(body.query).toEqual({ city: 'Dharwad', bedrooms: '2', minPricePaise: '500000' });
  });
});
