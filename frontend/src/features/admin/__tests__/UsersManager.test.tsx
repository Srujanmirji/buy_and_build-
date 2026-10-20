import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../admin.api');

import { fetchAdminUsers, setUserDisabled } from '../admin.api';
import { UsersManager } from '../components/UsersManager';

const USER = {
  id: '11111111-1111-4111-8111-111111111111',
  phone: '+919845012345',
  fullName: 'Rajesh Kumar',
  role: 'buyer' as const,
  city: 'Hubballi',
  isOnboarded: true,
  disabledAt: null,
  createdAt: '2026-08-01T00:00:00.000Z',
  listingCount: 2,
  providerCount: 0,
  orderCount: 1,
};

describe('UsersManager', () => {
  it('shows real accounts and what they have done', async () => {
    vi.mocked(fetchAdminUsers).mockResolvedValue([USER]);
    render(<UsersManager />);

    expect(await screen.findByText('Rajesh Kumar')).toBeInTheDocument();
    expect(screen.getByText('+919845012345')).toBeInTheDocument();
    expect(screen.getByText('2 listings · 1 order')).toBeInTheDocument();
    // The invented accounts this replaced.
    expect(screen.queryByText(/USR-9982/)).not.toBeInTheDocument();
  });

  it('says an account has done nothing rather than showing three zeroes', async () => {
    vi.mocked(fetchAdminUsers).mockResolvedValue([
      { ...USER, listingCount: 0, providerCount: 0, orderCount: 0 },
    ]);
    render(<UsersManager />);

    expect(await screen.findByText('Nothing yet')).toBeInTheDocument();
  });

  it('disables an account through the API, then re-reads the list', async () => {
    vi.mocked(fetchAdminUsers).mockResolvedValue([USER]);
    vi.mocked(setUserDisabled).mockResolvedValue(undefined);
    render(<UsersManager />);

    (await screen.findByRole('button', { name: 'Disable' })).click();

    await waitFor(() =>
      expect(vi.mocked(setUserDisabled)).toHaveBeenCalledWith(USER.id, true),
    );
  });

  it('offers Restore, not Disable, for an account already disabled', async () => {
    vi.mocked(fetchAdminUsers).mockResolvedValue([
      { ...USER, disabledAt: '2026-08-20T00:00:00.000Z' },
    ]);
    render(<UsersManager />);

    expect(await screen.findByRole('button', { name: 'Restore' })).toBeInTheDocument();
    expect(screen.getByText('Disabled')).toBeInTheDocument();
  });

  it('surfaces a refusal from the server, such as disabling yourself', async () => {
    vi.mocked(fetchAdminUsers).mockResolvedValue([USER]);
    vi.mocked(setUserDisabled).mockImplementation(() =>
      Promise.reject(new Error('You cannot disable your own account.')),
    );
    render(<UsersManager />);

    (await screen.findByRole('button', { name: 'Disable' })).click();

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('cannot disable your own account'),
    );
  });
});
