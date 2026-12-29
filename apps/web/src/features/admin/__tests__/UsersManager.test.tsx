import { render as bareRender, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../admin.api');

import { fetchAdminUsers, setUserDisabled, setUserVerifier } from '../admin.api';
import { UsersManager } from '../components/UsersManager';

const render = (ui: React.ReactElement) => bareRender(ui, { wrapper: MemoryRouter });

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

/** Presses Disable, writes the reason asked for, and confirms. */
async function disableWith(reason: string) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Disable' }));
  const dialog = screen.getByRole('dialog');
  if (reason) await user.type(within(dialog).getByRole('textbox'), reason);
  await user.click(within(dialog).getByRole('button', { name: 'Disable account' }));
  return dialog;
}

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

  it('disables an account only after naming the person and taking a reason', async () => {
    vi.mocked(fetchAdminUsers).mockResolvedValue([USER]);
    vi.mocked(setUserDisabled).mockReset().mockResolvedValue(undefined);
    render(<UsersManager />);

    const dialog = await disableWith('');
    expect(dialog).toHaveTextContent('Rajesh Kumar (+919845012345)');
    expect(dialog).toHaveTextContent('listings and service pages stay on the site');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('at least 3 characters');
    expect(dialog).not.toHaveTextContent(/poster/i);
    expect(setUserDisabled).not.toHaveBeenCalled();

    const user = userEvent.setup();
    await user.type(within(dialog).getByLabelText(/Reason/), ' Fake listings ');
    await user.click(within(dialog).getByRole('button', { name: 'Disable account' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(setUserDisabled).toHaveBeenCalledWith(USER.id, true, 'Fake listings');
  });

  it('restores an account on one press', async () => {
    vi.mocked(fetchAdminUsers).mockResolvedValue([
      { ...USER, disabledAt: '2026-08-20T00:00:00.000Z' },
    ]);
    vi.mocked(setUserDisabled).mockReset().mockResolvedValue(undefined);
    render(<UsersManager />);

    (await screen.findByRole('button', { name: 'Restore' })).click();

    await waitFor(() => expect(setUserDisabled).toHaveBeenCalledWith(USER.id, false));
  });

  it('gives focus back to the row once a disabled account is re-read from a slow server', async () => {
    vi.mocked(fetchAdminUsers)
      .mockReset()
      .mockResolvedValueOnce([USER])
      .mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return [{ ...USER, disabledAt: '2026-08-20T00:00:00.000Z' }];
      });
    vi.mocked(setUserDisabled).mockReset().mockResolvedValue(undefined);
    render(<UsersManager />);

    await disableWith('Fake listings');

    const restore = await screen.findByRole('button', { name: 'Restore' });
    await waitFor(() => expect(restore).toHaveFocus());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('starts in the reason box, and gives focus back to Disable when cancelled', async () => {
    vi.mocked(fetchAdminUsers).mockReset().mockResolvedValue([USER]);
    render(<UsersManager />);
    const user = userEvent.setup();
    const disable = await screen.findByRole('button', { name: 'Disable' });

    await user.click(disable);
    expect(within(screen.getByRole('dialog')).getByRole('textbox')).toHaveFocus();
    await user.keyboard('{Escape}');

    await waitFor(() => expect(disable).toHaveFocus());
  });

  it('closes the dialog and says so when the account is disabled but the list cannot be re-read', async () => {
    vi.mocked(fetchAdminUsers)
      .mockReset()
      .mockResolvedValueOnce([USER])
      .mockRejectedValue(new Error('Could not load accounts.'));
    vi.mocked(setUserDisabled).mockReset().mockResolvedValue(undefined);
    render(<UsersManager />);

    await disableWith('Fake listings');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load accounts.');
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

    const dialog = await disableWith('Fake listings');

    await waitFor(() =>
      expect(within(dialog).getByRole('alert')).toHaveTextContent('cannot disable your own account'),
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

  it('asks the server once after typing stops, not on every key', async () => {
    vi.mocked(fetchAdminUsers).mockReset().mockResolvedValue([USER]);
    render(<UsersManager />);
    await screen.findByText('Rajesh Kumar');

    await userEvent.setup().type(screen.getByLabelText('Search accounts'), 'raj');

    await waitFor(() =>
      expect(fetchAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'raj' })),
    );
    expect(fetchAdminUsers).toHaveBeenCalledTimes(2);
  });
});
