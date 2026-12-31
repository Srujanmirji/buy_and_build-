import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './appRouter';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { appRoutes } from './appRouter';
import { stubPremium } from './premiumTestUtils';

describe('Task 03 — Public Application Shell & Responsive Navigation', () => {
  it('renders application shell with all required accessibility landmarks', async () => {
    render(<App />);
    // The home route has a loader, so the first render is a tick away.
    await screen.findByRole('main');

    // Header, Main, Footer, and Navigation landmarks
    expect(screen.getAllByRole('banner').length).toBeGreaterThanOrEqual(1); // <header>
    expect(screen.getByRole('main')).toBeInTheDocument(); // <main>
    expect(screen.getByRole('contentinfo')).toBeInTheDocument(); // <footer>
    expect(screen.getAllByRole('navigation').length).toBeGreaterThanOrEqual(2); // Main & Mobile navs
  });

  it('renders keyboard accessibility skip link targeting main content', async () => {
    render(<App />);
    // The home route has a loader, so the first render is a tick away.
    await screen.findByRole('main');
    const skipLink = screen.getByText('Skip to main content');
    expect(skipLink).toBeInTheDocument();
    expect(skipLink).toHaveAttribute('href', '#main-content');
  });

  it('renders brand logo and primary navigation links in Header', async () => {
    render(<App />);
    // The home route has a loader, so the first render is a tick away.
    await screen.findByRole('main');
    const logos = screen.getAllByRole('link', { name: 'Buy N Build — home' });
    expect(logos.length).toBeGreaterThanOrEqual(1);

    expect(screen.getAllByRole('link', { name: 'Materials' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('link', { name: 'Properties' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('link', { name: 'Services' }).length).toBeGreaterThanOrEqual(1);
  });

  it('renders location indicator and Get Premium button', async () => {
    stubPremium();
    render(<App />);
    // The home route has a loader, so the first render is a tick away.
    await screen.findByRole('main');

    expect(screen.getAllByText('Hubballi').length).toBeGreaterThanOrEqual(1);
    expect(await screen.findByRole('link', { name: 'Get Premium' })).toHaveAttribute(
      'href',
      '/premium',
    );
  });

  it('hides the Get Premium button when membership is switched off', async () => {
    stubPremium({ isEnabled: false, pricePaise: null, freeTrialMonths: null });
    render(<App />);
    // The home route has a loader, so the first render is a tick away.
    await screen.findByRole('main');

    // The location indicator proves the header rendered — the button is absent
    // because membership is off, not because the shell failed to mount.
    expect(screen.getAllByText('Hubballi').length).toBeGreaterThanOrEqual(1);
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Get Premium' })).not.toBeInTheDocument(),
    );
  });

  it('renders mobile bottom navigation bar with Home, Materials, Properties, Services, Account', async () => {
    render(<App />);
    // The home route has a loader, so the first render is a tick away.
    await screen.findByRole('main');
    const mobileNav = screen.getByRole('navigation', { name: 'Mobile Navigation' });
    expect(mobileNav).toBeInTheDocument();

    expect(screen.getByRole('link', { name: /Home/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Account/ })).toBeInTheDocument();
  });

  it('renders unknown route within AppShell layout', async () => {
    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/non-existent-route'],
    });

    render(<RouterProvider router={memoryRouter} />);
    // The status comes from the catch-all route's loader now, so the screen
    // arrives a tick after the first render rather than during it.
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'This page does not exist',
    );
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
  });
});
