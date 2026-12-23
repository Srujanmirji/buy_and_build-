import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../admin.api');

import { fetchAdminUsers, setUserDisabled, setUserVerifier } from '../admin.api';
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

  it('says Deleted and offers no Restore for an account its owner deleted', async () => {
    vi.mocked(fetchAdminUsers).mockResolvedValue([
      { ...USER, fullName: null, disabledAt: '2026-08-20T00:00:00.000Z', isDeleted: true },
    ]);
    render(<UsersManager />);

    expect(await screen.findByText('Deleted')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Restore' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Disable' })).not.toBeInTheDocument();
  });

  it('still offers Disable for a deleted account that was restored by mistake', async () => {
    vi.mocked(fetchAdminUsers).mockResolvedValue([{ ...USER, fullName: null, isDeleted: true }]);
    render(<UsersManager />);

    expect(await screen.findByText('Deleted')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Disable' })).toBeInTheDocument();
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

describe('The verification role', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(setUserVerifier).mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['buyer', 'Make verifier', true],
    ['verifier', 'Remove verifier', false],
  ] as const)('for a %s offers "%s", after a confirmation', async (role, label, verifier) => {
    vi.mocked(fetchAdminUsers).mockResolvedValue([{ ...USER, role }]);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<UsersManager />);

    const button = await screen.findByRole('button', { name: label });
    button.click();
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Rajesh Kumar'));
    expect(setUserVerifier).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    button.click();
    await waitFor(() => expect(setUserVerifier).toHaveBeenCalledWith(USER.id, verifier));
  });

  it.each(['admin', 'driver', 'agent'] as const)('is not offered for a %s', async (role) => {
    vi.mocked(fetchAdminUsers).mockResolvedValue([{ ...USER, role }]);
    render(<UsersManager />);

    await screen.findByText('Rajesh Kumar');
    expect(screen.queryByRole('button', { name: /verifier/i })).not.toBeInTheDocument();
  });

  it('names the team in the list and the filter', async () => {
    vi.mocked(fetchAdminUsers).mockResolvedValue([{ ...USER, role: 'verifier' }]);
    render(<UsersManager />);

    await screen.findByText('Rajesh Kumar');
    expect(screen.getByRole('cell', { name: 'Verification team' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Verification team' })).toBeInTheDocument();
  });
});
