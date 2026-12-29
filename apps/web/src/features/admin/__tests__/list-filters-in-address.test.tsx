import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import * as api from '../admin.api';
import { UsersManager } from '../components/UsersManager';

afterEach(() => vi.restoreAllMocks());

function Address() {
  return <output data-testid="address">{useLocation().search}</output>;
}

test('the chosen group is kept in the address, the typed name is not', async () => {
  const fetch = vi.spyOn(api, 'fetchAdminUsers').mockResolvedValue([]);
  render(
    <MemoryRouter initialEntries={['/admin?tab=users&role=blocked']}>
      <UsersManager />
      <Address />
    </MemoryRouter>,
  );

  await waitFor(() => expect(fetch).toHaveBeenCalledWith({ q: '', status: 'blocked' }));
  fireEvent.change(screen.getByLabelText('Search accounts'), { target: { value: 'Asha' } });
  await waitFor(() => expect(fetch).toHaveBeenCalledWith({ q: 'Asha', status: 'blocked' }));
  fireEvent.click(screen.getByRole('button', { name: 'Buyers' }));

  expect(screen.getByTestId('address')).toHaveTextContent(/^\?tab=users&role=buyer$/);
});
