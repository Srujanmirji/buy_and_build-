import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import * as api from '../admin.api';
import { ProductsView } from '../components/ProductsView';

afterEach(() => vi.restoreAllMocks());

function Address() {
  return <output data-testid="address">{useLocation().search}</output>;
}

test('filters and page come from the address; a typed search stays out of it', async () => {
  const fetch = vi
    .spyOn(api, 'fetchAdminProducts')
    .mockResolvedValue({ items: [], total: 0, needsBrandCount: 0, needsGstCount: 0 } as never);
  vi.spyOn(api, 'fetchAdminCategories').mockResolvedValue([]);
  vi.spyOn(api, 'fetchAdminSubcategories').mockResolvedValue([]);
  render(
    <MemoryRouter initialEntries={['/admin?product-status=retired&product-page=2']}>
      <ProductsView />
      <Address />
    </MemoryRouter>,
  );

  await waitFor(() =>
    expect(fetch).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'retired', page: 2 })),
  );
  fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'cement' } });
  await waitFor(() =>
    expect(fetch).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'retired', page: 1, q: 'cement' }),
    ),
  );

  expect(screen.getByTestId('address')).toHaveTextContent(/^\?product-status=retired$/);
});
