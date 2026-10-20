import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { useUrlFilter } from '../hooks/use-url-filter';

function Harness() {
  const [city, setCity] = useUrlFilter('city', 'Hyderabad');
  const [tab, setTab] = useUrlFilter('tab', 'buy', ['buy', 'rent'] as const);
  const { search } = useLocation();

  return (
    <div>
      <p data-testid="city">{city}</p>
      <p data-testid="tab">{tab}</p>
      <p data-testid="search">{search || '(none)'}</p>
      <button onClick={() => setCity('Hubballi')}>Hubballi</button>
      <button onClick={() => setCity('Hyderabad')}>Hyderabad</button>
      <button onClick={() => setTab('rent')}>Rent</button>
    </div>
  );
}

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes><Route path="/properties" element={<Harness />} /></Routes>
    </MemoryRouter>,
  );

describe('useUrlFilter', () => {
  it('reads the filter from the URL so a shared link opens filtered', () => {
    renderAt('/properties?city=Hubballi&tab=rent');

    expect(screen.getByTestId('city')).toHaveTextContent('Hubballi');
    expect(screen.getByTestId('tab')).toHaveTextContent('rent');
  });

  it('falls back when the URL is absent', () => {
    renderAt('/properties');

    expect(screen.getByTestId('city')).toHaveTextContent('Hyderabad');
  });

  it('ignores a value outside the allowed set rather than rendering nothing', () => {
    // The URL is user-editable. ?tab=<script> must not reach the page.
    renderAt('/properties?tab=nonsense');

    expect(screen.getByTestId('tab')).toHaveTextContent('buy');
  });

  it('puts a chosen filter into the URL', async () => {
    const user = userEvent.setup();
    renderAt('/properties');

    await user.click(screen.getByRole('button', { name: 'Hubballi' }));

    expect(screen.getByTestId('search')).toHaveTextContent('city=Hubballi');
  });

  it('keeps the default out of the URL', async () => {
    // Otherwise every landing rewrites itself to a query string nobody typed,
    // and one page becomes several URLs to a search engine.
    const user = userEvent.setup();
    renderAt('/properties?city=Hubballi');

    await user.click(screen.getByRole('button', { name: 'Hyderabad' }));

    expect(screen.getByTestId('search')).toHaveTextContent('(none)');
  });

  it('leaves the other filters alone when one changes', async () => {
    const user = userEvent.setup();
    renderAt('/properties?city=Hubballi');

    await user.click(screen.getByRole('button', { name: 'Rent' }));

    expect(screen.getByTestId('search')).toHaveTextContent('city=Hubballi');
    expect(screen.getByTestId('search')).toHaveTextContent('tab=rent');
  });
});
