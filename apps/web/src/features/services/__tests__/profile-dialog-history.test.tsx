import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ServicesPage } from '../routes/ServicesPage';

vi.mock('../providers-search.api', () => ({ searchProviders: vi.fn() }));
vi.mock('../services.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services.api')>()),
  // The profile's details: left loading, the header is all these tests need.
  serviceCall: vi.fn(() => new Promise(() => {})),
}));

const provider = {
  id: '1',
  listingCode: 'srv-1',
  businessName: 'Keshwapur Electricals',
  category: 'electricians',
  about: '',
  locality: 'Keshwapur',
  city: 'Hubballi',
  pincode: '580023',
  experienceYears: 8,
  projectsCompleted: 40,
  ratingCount: 20,
  averageRating: 4.8,
  isVerified: true,
  publishedAt: '2026-08-17T12:00:00.000Z',
};

beforeEach(async () => {
  const { searchProviders } = await import('../providers-search.api');
  vi.mocked(searchProviders).mockReset();
  vi.mocked(searchProviders).mockResolvedValue({ items: [provider], total: 1 });
});

/** The directory, with the home page one step back in history. */
async function directory() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>Home page</p> },
      { path: '/services', element: <ServicesPage /> },
    ],
    { initialEntries: ['/', '/services?city=Dharwad'], initialIndex: 1 },
  );
  render(<RouterProvider router={router} />);
  await screen.findByRole('heading', { name: 'Keshwapur Electricals' });
  return router;
}

const profileDialog = () => screen.queryByRole('dialog', { name: 'Keshwapur Electricals' });

describe('profile dialog and the back button', () => {
  it('opens the profile as its own history entry, which back closes', async () => {
    const user = userEvent.setup();
    const router = await directory();

    await user.click(screen.getByRole('button', { name: 'View profile' }));
    expect(profileDialog()).toBeInTheDocument();
    expect(router.state.location.search).toBe('?city=Dharwad&profile=srv-1');

    await act(() => router.navigate(-1));
    expect(profileDialog()).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/services');
    expect(screen.getByRole('heading', { name: 'Keshwapur Electricals' })).toBeInTheDocument();
  });

  it('does not search again when a profile opens or closes', async () => {
    const user = userEvent.setup();
    const router = await directory();
    const { searchProviders } = await import('../providers-search.api');

    await user.click(screen.getByRole('button', { name: 'View profile' }));
    await act(() => router.navigate(-1));
    expect(searchProviders).toHaveBeenCalledTimes(1);
  });

  it('closing with × leaves no extra entry, so back then leaves the directory', async () => {
    const user = userEvent.setup();
    const router = await directory();

    await user.click(screen.getByRole('button', { name: 'View profile' }));
    await user.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(profileDialog()).not.toBeInTheDocument();
    expect(router.state.location.search).toBe('?city=Dharwad');

    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).toBe('/');
  });
});
