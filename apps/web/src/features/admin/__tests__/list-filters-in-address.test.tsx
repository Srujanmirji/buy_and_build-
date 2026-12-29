import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import * as api from '../admin.api';
import { UsersManager } from '../components/UsersManager';

afterEach(() => vi.restoreAllMocks());

test('the chosen group is kept in the address, the typed name is not', async () => {
  const fetch = vi.spyOn(api, 'fetchAdminUsers').mockResolvedValue([]);
  const router = createMemoryRouter([{ path: '/admin', element: <UsersManager /> }], {
    initialEntries: ['/admin?tab=users&role=blocked'],
  });
  render(<RouterProvider router={router} />);

  await waitFor(() => expect(fetch).toHaveBeenCalledWith({ q: '', status: 'blocked' }));
  fireEvent.change(screen.getByLabelText('Search accounts'), { target: { value: 'Asha' } });
  await waitFor(() => expect(fetch).toHaveBeenCalledWith({ q: 'Asha', status: 'blocked' }));
  fireEvent.click(screen.getByRole('button', { name: 'Buyers' }));

  await waitFor(() => expect(router.state.location.search).toBe('?tab=users&role=buyer'));
  // The page stays where it was scrolled.
  expect(router.state.preventScrollReset).toBe(true);
});
