import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes } from 'react-router';

import { RequireAuth } from '../../../app/guards/RequireAuth';
import * as otp from '../../../shared/api/otp-auth.api';
import { clearSession, getSession, setSession } from '../../../shared/stores/session.store';
import type { UserProfile } from '../../../shared/types/auth';
import * as api from '../account-deletion.api';
import { DeleteAccount } from '../components/DeleteAccount';

const USER = {
  id: 'u1',
  name: 'Ravi',
  phone: '+919845012345',
  email: '',
  role: 'home_builder',
  city: '',
  pincode: '',
  deliverySpeed: 'standard',
  interestedCategories: [],
  whatsappNotifications: false,
  isOnboarded: true,
  createdAt: '2026-01-01T00:00:00.000Z',
} as UserProfile;

function renderSection() {
  return render(
    <MemoryRouter initialEntries={['/account/profile']}>
      <Routes>
        <Route path="/account/profile" element={<DeleteAccount />} />
        <Route path="/delete-account" element={<p>Deleted page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Delete account', () => {
  beforeEach(() => {
    setSession(USER);
    vi.spyOn(otp, 'sendPhoneOtp').mockResolvedValue(undefined);
    vi.spyOn(api, 'deleteAccount').mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    clearSession();
  });

  test('closing the window returns the keyboard to the button that opened it', async () => {
    vi.spyOn(api, 'fetchDeletionCheck').mockResolvedValue({ canDelete: true, blockers: [] });
    const user = userEvent.setup();
    renderSection();

    for (const name of ['Close', 'Keep my account']) {
      await user.click(screen.getByRole('button', { name: 'Delete account…' }));
      await user.click(await screen.findByRole('button', { name, hidden: true }));
      expect(screen.getByRole('button', { name: 'Delete account…' })).toHaveFocus();
    }
  });

  test('explains, texts the account’s own number, deletes, signs out', async () => {
    vi.spyOn(api, 'fetchDeletionCheck').mockResolvedValue({ canDelete: true, blockers: [] });
    const user = userEvent.setup();
    sessionStorage.setItem('bnb:draft:request:x', '{}');
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Delete account…' }));
    expect(
      await screen.findByText(/Records of anything you have already bought, sold or paid for here/),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Text a code to +91 9845012345' }));
    await waitFor(() => expect(otp.sendPhoneOtp).toHaveBeenCalledWith('9845012345'));

    for (const [index, digit] of [...'123456'].entries()) {
      await user.type(await screen.findByLabelText(`Digit ${index + 1}`), digit);
    }

    expect(await screen.findByText('Deleted page')).toBeInTheDocument();
    expect(api.deleteAccount).toHaveBeenCalledWith({ phone: '9845012345', code: '123456' });
    // The session goes as the account page does, a moment after the next one shows.
    await waitFor(() => expect(getSession()).toBeNull());
    expect(sessionStorage.getItem('bnb:draft:request:x')).toBeNull();
  });

  test('behind the signed-in guard, it still ends on the page that says it worked', async () => {
    vi.spyOn(api, 'fetchDeletionCheck').mockResolvedValue({ canDelete: true, blockers: [] });
    const user = userEvent.setup();
    // The site's own router: the guard redirects the moment the session goes.
    const router = createMemoryRouter(
      [
        { path: '/account/profile', element: <RequireAuth><DeleteAccount /></RequireAuth> },
        { path: '/delete-account', element: <p>Deleted page</p>, loader: () => null },
        { path: '/auth', element: <p>Sign-in page</p> },
      ],
      { initialEntries: ['/account/profile'] },
    );
    const visited: string[] = [];
    router.subscribe(({ location }) => visited.push(location.pathname));
    render(<RouterProvider router={router} />);

    await user.click(screen.getByRole('button', { name: 'Delete account…' }));
    await user.click(await screen.findByRole('button', { name: /Text a code/ }));
    for (const [index, digit] of [...'123456'].entries()) {
      await user.type(await screen.findByLabelText(`Digit ${index + 1}`), digit);
    }

    await waitFor(() => expect(getSession()).toBeNull());
    expect(await screen.findByText('Deleted page')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?deleted=1');
    expect(visited).not.toContain('/auth');
  });

  test('says what blocks it, and sends no code', async () => {
    vi.spyOn(api, 'fetchDeletionCheck').mockResolvedValue({
      canDelete: false,
      blockers: [{ kind: 'open_order', message: 'You have 1 order that is not delivered yet.' }],
    });
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Delete account…' }));

    expect(await screen.findByText('You have 1 order that is not delivered yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Text a code/ })).not.toBeInTheDocument();
    expect(otp.sendPhoneOtp).not.toHaveBeenCalled();
  });

  test('a refused deletion shows why and keeps the person signed in', async () => {
    vi.spyOn(api, 'fetchDeletionCheck').mockResolvedValue({ canDelete: true, blockers: [] });
    vi.mocked(api.deleteAccount).mockRejectedValue(new Error('That code was for a different number.'));
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Delete account…' }));
    await user.click(await screen.findByRole('button', { name: /Text a code/ }));
    for (const [index, digit] of [...'123456'].entries()) {
      await user.type(await screen.findByLabelText(`Digit ${index + 1}`), digit);
    }

    expect(await screen.findByRole('alert')).toHaveTextContent('different number');
    expect(getSession()).not.toBeNull();
  });

  test('a failed check can be retried', async () => {
    const check = vi
      .spyOn(api, 'fetchDeletionCheck')
      .mockRejectedValueOnce(new Error('Could not check your account.'))
      .mockResolvedValue({ canDelete: true, blockers: [] });
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Delete account…' }));
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('button', { name: /Text a code/ })).toBeInTheDocument();
    expect(check).toHaveBeenCalledTimes(2);
  });
});
