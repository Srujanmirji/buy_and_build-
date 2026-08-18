import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProfileForm } from '../features/account/components/ProfileForm';

vi.mock('../features/account/profile.client', () => ({
  fetchProfile: vi.fn(),
  updateProfile: vi.fn(),
}));

const PROFILE = {
  id: 'user-1',
  phone: '+919845012345',
  fullName: 'Srujan',
  email: null,
  role: 'buyer' as const,
  buyerRole: null,
  city: 'Hubballi',
  pincode: '580030',
  gstin: null,
  deliverySpeed: 'standard' as const,
  interestedCategories: [],
  whatsappNotifications: true,
  isOnboarded: true,
};

async function renderForm(profile = PROFILE) {
  const { fetchProfile } = await import('../features/account/profile.client');
  vi.mocked(fetchProfile).mockResolvedValue(profile as never);
  render(<ProfileForm />);
  return screen.findByTestId('profile-form');
}

describe('Profile', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows the details the server holds', async () => {
    await renderForm();

    expect(screen.getByLabelText(/Full name/i)).toHaveValue('Srujan');
    expect(screen.getByLabelText(/City/i)).toHaveValue('Hubballi');
    expect(screen.getByLabelText(/Pincode/i)).toHaveValue('580030');
  });

  it('will not let the phone number be edited here', async () => {
    // It is the identity the session was issued against. Changing it belongs
    // behind a fresh OTP, and the server refuses it regardless.
    await renderForm();

    expect(screen.getByLabelText(/Mobile number/i)).toHaveAttribute('readonly');
  });

  it('sends only the fields that were actually changed', async () => {
    // The failure this guards: sending the whole form back and blanking a
    // field the user never touched.
    const user = userEvent.setup();
    const { updateProfile } = await import('../features/account/profile.client');
    vi.mocked(updateProfile).mockResolvedValue({ ...PROFILE, email: 'a@b.in' } as never);
    await renderForm();

    await user.type(screen.getByLabelText(/Email/i), 'a@b.in');
    await user.click(screen.getByRole('button', { name: /Save changes/i }));

    await waitFor(() => expect(vi.mocked(updateProfile)).toHaveBeenCalledWith({ email: 'a@b.in' }));
  });

  it('cannot be saved until something changes', async () => {
    await renderForm();

    expect(screen.getByRole('button', { name: /Save changes/i })).toBeDisabled();
  });

  it('reports a rejected save instead of claiming success', async () => {
    const user = userEvent.setup();
    const { updateProfile } = await import('../features/account/profile.client');
    vi.mocked(updateProfile).mockRejectedValue(
      new Error('That email already belongs to another account'),
    );
    await renderForm();

    await user.type(screen.getByLabelText(/Email/i), 'taken@example.com');
    await user.click(screen.getByRole('button', { name: /Save changes/i }));

    expect(await screen.findByTestId('profile-error')).toHaveTextContent(/already belongs/i);
    expect(screen.queryByText(/^Saved at/)).not.toBeInTheDocument();
  });

  it('says so when the profile cannot be loaded', async () => {
    const { fetchProfile } = await import('../features/account/profile.client');
    vi.mocked(fetchProfile).mockRejectedValue(new Error('Sign in to continue'));

    render(<ProfileForm />);

    expect(await screen.findByTestId('profile-error')).toHaveTextContent(/Sign in to continue/i);
  });

  it('discards edits without saving them', async () => {
    const user = userEvent.setup();
    const { updateProfile } = await import('../features/account/profile.client');
    await renderForm();

    await user.type(screen.getByLabelText(/Full name/i), ' Mirji');
    await user.click(screen.getByRole('button', { name: /Discard/i }));

    expect(screen.getByLabelText(/Full name/i)).toHaveValue('Srujan');
    expect(vi.mocked(updateProfile)).not.toHaveBeenCalled();
  });
});
