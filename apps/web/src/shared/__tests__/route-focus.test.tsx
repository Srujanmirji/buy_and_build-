import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { RouteFocus } from '../components/RouteFocus';

function Shell() {
  return (
    <MemoryRouter initialEntries={['/one']}>
      <RouteFocus />
      <main id="main-content" tabIndex={-1}>
        <Routes>
          <Route
            path="/one"
            element={
              <>
                <h1>Page one</h1>
                <Link to="/two">Go to two</Link>
                <Link to="/one?sort=price">Sort by price</Link>
              </>
            }
          />
          <Route path="/two" element={<h1>Page two</h1>} />
        </Routes>
      </main>
    </MemoryRouter>
  );
}

it('moves focus to the new page heading after a client-side navigation', async () => {
  const user = userEvent.setup();
  render(<Shell />);

  await user.click(screen.getByRole('link', { name: 'Go to two' }));

  expect(screen.getByRole('heading', { name: 'Page two' })).toHaveFocus();
});

it('leaves focus alone when only the query string changes', async () => {
  const user = userEvent.setup();
  render(<Shell />);
  const sort = screen.getByRole('link', { name: 'Sort by price' });

  await user.click(sort);

  expect(sort).toHaveFocus();
  expect(screen.getByRole('heading', { name: 'Page one' })).not.toHaveFocus();
});
