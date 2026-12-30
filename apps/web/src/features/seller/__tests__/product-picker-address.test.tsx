import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import * as api from '../seller.api';
import { ProductPicker } from '../components/ProductPicker';

afterEach(() => vi.restoreAllMocks());

const SHELVES = [
  {
    slug: 'cement',
    name: 'Cement',
    count: 3,
    subcategories: [{ slug: 'opc', name: 'OPC', count: 2 }],
  },
];

test('the open shelf and the search come from the address and go back to it', async () => {
  vi.spyOn(api, 'fetchSellerShelves').mockResolvedValue(SHELVES as never);
  const fetch = vi.fn().mockResolvedValue({ items: [], total: 0 });
  // A data router, as the site has: the address changes a moment after the click.
  const router = createMemoryRouter(
    [{ path: '/', element: <ProductPicker chosen={[]} onChange={() => {}} fetchProducts={fetch} /> }],
    { initialEntries: ['/?pick-category=cement&pick-sub=opc&pick-q=acc'] },
  );
  render(<RouterProvider router={router} />);
  const asked = (query: object) =>
    waitFor(() => expect(fetch).toHaveBeenLastCalledWith(expect.objectContaining(query), expect.anything()));

  await asked({ category: 'cement', subcategory: 'opc', q: 'acc', page: 1 });
  expect(fetch).toHaveBeenCalledTimes(1);
  const box = screen.getByRole<HTMLInputElement>('searchbox');
  expect(box.value).toBe('acc');

  fetch.mockClear();
  fireEvent.change(box, { target: { value: 'ultra' } });
  await asked({ category: 'cement', subcategory: 'opc', q: 'ultra' });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(router.state.location.search).toBe('?pick-category=cement&pick-sub=opc&pick-q=ultra');

  fireEvent.click(screen.getByRole('button', { name: 'All categories' }));
  await waitFor(() => expect(router.state.location.search).toBe('?pick-q=ultra'));
});

test('a search typed again after "Show more" starts at its first page', async () => {
  vi.spyOn(api, 'fetchSellerShelves').mockResolvedValue(SHELVES as never);
  const item = { id: 'sku-1', name: 'OPC 53', brand: 'ACC', category: 'cement', unit: 'bag' };
  const fetch = vi.fn().mockResolvedValue({ items: [item], total: 2 });
  const router = createMemoryRouter(
    [{ path: '/', element: <ProductPicker chosen={[]} onChange={() => {}} fetchProducts={fetch} /> }],
    { initialEntries: ['/?pick-q=acc'] },
  );
  render(<RouterProvider router={router} />);
  const asked = (query: object) =>
    waitFor(() => expect(fetch).toHaveBeenLastCalledWith(expect.objectContaining(query), expect.anything()));

  fireEvent.click(await screen.findByRole('button', { name: /Show more/ }));
  await asked({ q: 'acc', page: 2 });
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'acc s' } });
  await asked({ q: 'acc s', page: 1 });
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'acc' } });

  await asked({ q: 'acc', page: 1 });
});

test('a product we do not list can be asked for, in a new tab', async () => {
  vi.spyOn(api, 'fetchSellerShelves').mockResolvedValue(SHELVES as never);
  const fetch = vi.fn().mockResolvedValue({ items: [], total: 0 });
  const router = createMemoryRouter(
    [{ path: '/', element: <ProductPicker chosen={[]} onChange={() => {}} fetchProducts={fetch} /> }],
    { initialEntries: ['/?pick-q=Ramco%20PPC'] },
  );
  render(<RouterProvider router={router} />);

  const link = await screen.findByRole('link', { name: 'ask our team to add it' });
  expect(link).toHaveAttribute('href', '/support?sell=Ramco%20PPC#ticket');
  expect(link).toHaveAttribute('target', '_blank');
});
