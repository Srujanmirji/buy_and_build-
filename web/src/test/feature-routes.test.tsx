import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { router } from '../routes/router';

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

    const revealBtn = screen.getAllByRole('button', { name: 'Reveal Contact Number' })[0];
    fireEvent.click(revealBtn);

    // Unlocked phone number displays after explicit reveal action
    expect(screen.getByText('+91 98450 88776')).toBeInTheDocument();
  });

  it('renders /services route with local trade professionals', () => {
    const memoryRouter = createMemoryRouter(router.routes, {
      initialEntries: ['/services'],
    });

    render(<RouterProvider router={memoryRouter} />);
    expect(screen.getByRole('heading', { name: 'Local Services Directory' })).toBeInTheDocument();
    expect(screen.getByText('BuildRight Architects & Interior Designers')).toBeInTheDocument();
  });

  it('renders /auth flow with phone input and OTP steps', () => {
    const memoryRouter = createMemoryRouter(router.routes, {
      initialEntries: ['/auth'],
    });

    render(<RouterProvider router={memoryRouter} />);
    expect(screen.getByText('Welcome to Buy N Build')).toBeInTheDocument();

    const phoneInput = screen.getByPlaceholderText('98450 12345');
    fireEvent.change(phoneInput, { target: { value: '9845012345' } });

    const getOtpBtn = screen.getByRole('button', { name: 'Get OTP Verification Code' });
    fireEvent.click(getOtpBtn);

    expect(screen.getByText('Enter Verification Code')).toBeInTheDocument();
  });

  it('renders /account and /seller dashboard routes', () => {
    const memoryRouter1 = createMemoryRouter(router.routes, {
      initialEntries: ['/account'],
    });

    const { unmount } = render(<RouterProvider router={memoryRouter1} />);
    expect(screen.getByRole('heading', { name: 'My Account' })).toBeInTheDocument();
    unmount();

    const memoryRouter2 = createMemoryRouter(router.routes, {
      initialEntries: ['/seller'],
    });

    render(<RouterProvider router={memoryRouter2} />);
    expect(
      screen.getByRole('heading', { name: /Grow Your Business with Buy & Build/i }),
    ).toBeInTheDocument();
  });
});
