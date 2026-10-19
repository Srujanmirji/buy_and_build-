import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { router } from '../routes/router';
import { signInAsBuyer } from './sessionTestUtils';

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

  it('renders /properties route and enforces contact gating security', () => {
    const memoryRouter = createMemoryRouter(router.routes, {
      initialEntries: ['/properties'],
    });

    render(<RouterProvider router={memoryRouter} />);
    expect(screen.getByRole('heading', { name: 'Properties for Buy & Rent' })).toBeInTheDocument();
    expect(screen.getByText('3 BHK Independent Luxury Villa')).toBeInTheDocument();

    // Zero phone number leakage for locked contact (Suresh Kulkarni)
    expect(screen.queryByText('+91 98450 88776')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: '3 BHK Independent Luxury Villa' }));
    const revealBtn = screen.getByRole('button', { name: 'Reveal Contact Number' });
    fireEvent.click(revealBtn);

    // The browser must never manufacture an unlocked contact.
    expect(screen.queryByText('+91 98450 88776')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Contact reveal requires an authenticated server response/),
    ).toBeInTheDocument();
  });

  it('renders /services route with local trade professionals', () => {
    const memoryRouter = createMemoryRouter(router.routes, {
      initialEntries: ['/services'],
    });

    render(<RouterProvider router={memoryRouter} />);
    expect(screen.getByRole('heading', { name: 'Local Services Directory' })).toBeInTheDocument();
    expect(screen.getByText('BuildRight Architects & Interior Designers')).toBeInTheDocument();
  });

  it('honours homepage service search links and shows an empty state for unmatched queries', () => {
    const memoryRouter = createMemoryRouter(router.routes, {
      initialEntries: ['/services?search=BuildRight&city=Hubballi&category=Architects'],
    });
    render(<RouterProvider router={memoryRouter} />);
    expect(screen.getByText('1 sample providers match your search.')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'BuildRight Architects & Interior Designers' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Ramesh Kumar - Master Electrician')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search service providers'), {
      target: { value: 'no such provider' },
    });
    expect(screen.getByText('No matching service providers')).toBeInTheDocument();
    expect(memoryRouter.state.location.search).toContain('search=no+such+provider');
  });

  it('renders /auth flow with phone input and OTP steps', () => {
    const memoryRouter = createMemoryRouter(router.routes, {
      initialEntries: ['/auth'],
    });

    render(<RouterProvider router={memoryRouter} />);
    expect(screen.getByRole('heading', { name: /Welcome to Buy & Build/i })).toBeInTheDocument();

    const phoneInput = screen.getByPlaceholderText('98450 12345');
    fireEvent.change(phoneInput, { target: { value: '9845012345' } });

    const getOtpBtn = screen.getByRole('button', { name: /Send Verification OTP →/i });
    fireEvent.click(getOtpBtn);

    expect(screen.getByText(/OTP Sent to \+91/i)).toBeInTheDocument();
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
