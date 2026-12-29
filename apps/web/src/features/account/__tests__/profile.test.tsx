import { beforeEach, describe, expect, it, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProfileForm } from '../components/ProfileForm';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';

vi.mock('../profile.api', () => ({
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

/** A data router, which the unsaved-changes guard needs. */
const renderRouted = () =>
  render(
    <RouterProvider
      router={createMemoryRouter([
        { path: '/', element: <><Link to="/elsewhere">Elsewhere</Link><ProfileForm /></> },
        { path: '/elsewhere', element: <p>Another page</p> },
      ])}
    />,
  );

async function renderForm(profile = PROFILE) {
  const { fetchProfile } = await import('../profile.api');
  vi.mocked(fetchProfile).mockResolvedValue(profile as never);
  renderRouted();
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
    const { updateProfile } = await import('../profile.api');
    vi.mocked(updateProfile).mockResolvedValue({ ...PROFILE, email: 'a@b.in' } as never);
    await renderForm();

    await user.type(screen.getByLabelText(/Email/i), 'a@b.in');
    await user.click(screen.getByRole('button', { name: /Save changes/i }));

    await waitFor(() => expect(vi.mocked(updateProfile)).toHaveBeenCalledWith({ email: 'a@b.in' }));
  });

  it('shows each problem beside its field and saves nothing', async () => {
    const user = userEvent.setup();
    const { updateProfile } = await import('../profile.api');
    await renderForm();

    await user.type(screen.getByLabelText(/Email/i), 'not-an-address');
    await user.clear(screen.getByLabelText(/Pincode/i));
    await user.click(screen.getByRole('button', { name: /Save changes/i }));

    const email = screen.getByLabelText(/Email/i);
    expect(email).toHaveAccessibleDescription(/Enter an email address/);
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveFocus();
    expect(screen.getByLabelText(/Pincode/i)).toHaveAccessibleDescription('Enter a 6-digit pincode.');
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    expect(vi.mocked(updateProfile)).not.toHaveBeenCalled();
  });

  it('leaves an optional field alone when what was typed is taken out again', async () => {
    const user = userEvent.setup();
    const { updateProfile } = await import('../profile.api');
    vi.mocked(updateProfile).mockResolvedValue(PROFILE as never);
    await renderForm();

    await user.type(screen.getByLabelText(/GSTIN/i), '2');
    await user.clear(screen.getByLabelText(/GSTIN/i));
    expect(screen.getByRole('button', { name: /Save changes/i })).toBeDisabled();

    await user.type(screen.getByLabelText(/City/i), ' West');
    await user.click(screen.getByRole('button', { name: /Save changes/i }));
    await waitFor(() =>
      expect(vi.mocked(updateProfile)).toHaveBeenCalledWith({ city: 'Hubballi West' }),
    );
  });

  it('cannot be saved until something changes', async () => {
    await renderForm();

    expect(screen.getByRole('button', { name: /Save changes/i })).toBeDisabled();
  });

  it('reports a rejected save instead of claiming success', async () => {
    const user = userEvent.setup();
    const { updateProfile } = await import('../profile.api');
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
    const { fetchProfile } = await import('../profile.api');
    vi.mocked(fetchProfile).mockRejectedValue(new Error('Sign in to continue'));

    renderRouted();

    expect(await screen.findByTestId('profile-error')).toHaveTextContent(/Sign in to continue/i);
  });

  it('discards edits without saving them', async () => {
    const user = userEvent.setup();
    const { updateProfile } = await import('../profile.api');
    await renderForm();

    await user.type(screen.getByLabelText(/Full name/i), ' Mirji');
    await user.click(screen.getByRole('button', { name: /Discard/i }));

    expect(screen.getByLabelText(/Full name/i)).toHaveValue('Srujan');
    expect(vi.mocked(updateProfile)).not.toHaveBeenCalled();
  });
});

test('asks before leaving with changes that are not saved, and stays on No', async () => {
  const user = userEvent.setup();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  await renderForm();

  await user.type(screen.getByLabelText(/Full name/i), 'x');
  await user.click(screen.getByRole('link', { name: 'Elsewhere' }));

  expect(confirm).toHaveBeenCalledWith('You have changes that are not saved. Leave without saving?');
  expect(screen.getByTestId('profile-form')).toBeInTheDocument();
  confirm.mockRestore();
});

test('says why Save cannot be pressed yet', async () => {
  await renderForm();

  expect(screen.getByRole('button', { name: 'Save changes' })).toHaveAccessibleDescription('Change something to save it.');
});

