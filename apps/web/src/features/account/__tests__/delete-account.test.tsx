import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';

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
    vi.spyOn(otp, 'checkOtpAllowance').mockResolvedValue(undefined);
    vi.spyOn(otp, 'sendPhoneOtp').mockResolvedValue(undefined);
    vi.spyOn(otp, 'verifyPhoneOtpToken').mockResolvedValue('msg91-token');
    vi.spyOn(api, 'deleteAccount').mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    clearSession();
  });

  test('explains, texts the account’s own number, deletes, signs out', async () => {
    vi.spyOn(api, 'fetchDeletionCheck').mockResolvedValue({ canDelete: true, blockers: [] });
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Delete account…' }));
    expect(await screen.findByText(/Orders, invoices and payment records/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Text a code to +91 9845012345' }));
    await waitFor(() => expect(otp.sendPhoneOtp).toHaveBeenCalledWith('9845012345'));

    for (const [index, digit] of [...'123456'].entries()) {
      await user.type(screen.getByLabelText(`Digit ${index + 1}`), digit);
    }

    expect(await screen.findByText('Deleted page')).toBeInTheDocument();
    expect(api.deleteAccount).toHaveBeenCalledWith('msg91-token');
    expect(getSession()).toBeNull();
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
