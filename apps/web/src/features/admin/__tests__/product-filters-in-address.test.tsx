import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import * as api from '../admin.api';
import { ProductsView } from '../components/ProductsView';

afterEach(() => vi.restoreAllMocks());

test('filters and page come from the address; a typed search stays out of it', async () => {
  const fetch = vi
    .spyOn(api, 'fetchAdminProducts')
    .mockResolvedValue({ items: [], total: 0, needsBrandCount: 0, needsGstCount: 0 } as never);
  vi.spyOn(api, 'fetchAdminCategories').mockResolvedValue([]);
  vi.spyOn(api, 'fetchAdminSubcategories').mockResolvedValue([]);
  // A data router, as the site has: the address changes a moment after the search does.
  const router = createMemoryRouter([{ path: '/admin', element: <ProductsView /> }], {
    initialEntries: ['/admin?product-status=retired&product-page=2'],
  });
  render(<RouterProvider router={router} />);

  await waitFor(() =>
    expect(fetch).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'retired', page: 2 })),
  );
  const box = await screen.findByRole('searchbox');
  fetch.mockClear();
  fireEvent.change(box, { target: { value: 'cement' } });
  await waitFor(() =>
    expect(fetch).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'retired', page: 1, q: 'cement' }),
    ),
  );

  await waitFor(() => expect(router.state.location.search).toBe('?product-status=retired'));
  await screen.findByRole('searchbox');
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(router.state.preventScrollReset).toBe(true);
});
