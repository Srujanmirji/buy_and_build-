import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { router } from '../routes/router';
import { signInAsBuyer } from './sessionTestUtils';

vi.mock('../features/auth/otp-auth.client', () => ({
  retryPhoneOtp: vi.fn().mockResolvedValue(undefined),
  sendPhoneOtp: vi.fn().mockResolvedValue(undefined),
  verifyPhoneOtp: vi.fn().mockResolvedValue({
    onboardingRequired: true,
    user: {
      id: '11111111-1111-4111-8111-111111111111',
      phone: '+919845012345',
      role: 'buyer',
      isOnboarded: false,
    },
  }),
}));

describe('Task 05 — Feature Routes & URL State Integration', () => {
  it('renders /materials route with category filters and INR pricing', () => {
    const memoryRouter = createMemoryRouter(router.routes, {
      initialEntries: ['/materials'],
    });

    render(<RouterProvider router={memoryRouter} />);
    expect(
      screen.getByRole('heading', { name: 'Construction Materials Marketplace' }),
    ).toBeInTheDocument();
    expect(screen.getByText('UltraTech Super Cement (OPC 53 Grade)')).toBeInTheDocument();
    // Verify integer paise formatted display ₹380
    expect(screen.getAllByText('₹380')[0]).toBeInTheDocument();
  });

  it('renders /properties and never ships a phone number to the public list', async () => {
    // Rewritten when the results became data-driven. The old version revealed a
    // fixture's phone number in the list; the public search endpoint now sends
    // no contact details at all, so there is nothing there to leak and nothing
    // to reveal. Contact moved to the listing's own page, behind sign-in.
    const memoryRouter = createMemoryRouter(router.routes, {
      initialEntries: ['/properties'],
    });

    render(<RouterProvider router={memoryRouter} />);

    expect(
      screen.getByRole('heading', { name: 'Properties for Buy & Rent' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('+91 98450 88776')).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\+91\s?9\d{4}\s?\d{5}/);
  });

  it('renders /services and never ships a phone number to the public directory', () => {
    // The provider it used to assert on was a fixture rendered into hard-coded
    // markup; one card even showed a masked phone belonging to nobody. The
    // directory endpoint now sends no contact details at all.
    const memoryRouter = createMemoryRouter(router.routes, {
      initialEntries: ['/services'],
    });

    render(<RouterProvider router={memoryRouter} />);

    expect(screen.getByRole('heading', { name: 'Local Services Directory' })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\+91\s?9\d{4}\s?\d{5}/);
    expect(document.body.textContent).not.toMatch(/98•/);
  });

  it('renders /auth flow with phone input and OTP steps', async () => {
    const memoryRouter = createMemoryRouter(router.routes, {
      initialEntries: ['/auth'],
    });

    render(<RouterProvider router={memoryRouter} />);
    expect(screen.getByRole('heading', { name: /Sign in to Buy N Build/i })).toBeInTheDocument();

    const phoneInput = screen.getByPlaceholderText('98450 12345');
    fireEvent.change(phoneInput, { target: { value: '9845012345' } });

    const getOtpBtn = screen.getByRole('button', { name: /Send verification code/i });
    fireEvent.click(getOtpBtn);

    expect(await screen.findByText(/\+91 9845012345/i)).toBeInTheDocument();
    // Six discrete boxes replace the single OTP field.
    expect(screen.getByLabelText(/Digit 6/i)).toBeInTheDocument();
  });

  it('renders /account and /seller dashboard routes', async () => {
    // /account is behind RequireAuth, and both routes are lazy-loaded.
    signInAsBuyer();

    const memoryRouter1 = createMemoryRouter(router.routes, {
      initialEntries: ['/account'],
    });

    const { unmount } = render(<RouterProvider router={memoryRouter1} />);
    expect(await screen.findByRole('heading', { name: 'My Account' })).toBeInTheDocument();
    unmount();

    const memoryRouter2 = createMemoryRouter(router.routes, {
      initialEntries: ['/seller'],
    });

    render(<RouterProvider router={memoryRouter2} />);
    expect(
      await screen.findByRole('heading', { name: /Grow Your Business with Buy & Build/i }),
    ).toBeInTheDocument();
  });

  // Guard redirect behaviour is covered in route-guards.test.tsx.
});
