import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../app/App';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { router } from '../routes/router';
import { stubPremium } from './premiumTestUtils';

describe('Task 03 — Public Application Shell & Responsive Navigation', () => {
  it('renders application shell with all required accessibility landmarks', () => {
    render(<App />);

    // Header, Main, Footer, and Navigation landmarks
    expect(screen.getAllByRole('banner').length).toBeGreaterThanOrEqual(1); // <header>
    expect(screen.getByRole('main')).toBeInTheDocument(); // <main>
    expect(screen.getByRole('contentinfo')).toBeInTheDocument(); // <footer>
    expect(screen.getAllByRole('navigation').length).toBeGreaterThanOrEqual(2); // Main & Mobile navs
  });

  it('renders keyboard accessibility skip link targeting main content', () => {
    render(<App />);
    const skipLink = screen.getByText('Skip to main content');
    expect(skipLink).toBeInTheDocument();
    expect(skipLink).toHaveAttribute('href', '#main-content');
  });

  it('renders brand logo and primary navigation links in Header', () => {
    render(<App />);
    const logos = screen.getAllByRole('link', { name: 'Buy N Build — home' });
    expect(logos.length).toBeGreaterThanOrEqual(1);

    expect(screen.getAllByRole('link', { name: 'Materials' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('link', { name: 'Properties' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('link', { name: 'Services' }).length).toBeGreaterThanOrEqual(1);
  });

  it('renders location indicator and Go Premium button', async () => {
    stubPremium();
    render(<App />);

    expect(screen.getAllByText('Dharwad').length).toBeGreaterThanOrEqual(1);
    expect(await screen.findByRole('link', { name: 'Go Premium' })).toHaveAttribute(
      'href',
      '/account',
    );
  });

  it('hides the Go Premium button when membership is switched off', async () => {
    stubPremium({ isEnabled: false, pricePaise: null, freeTrialMonths: null });
    render(<App />);

    // The location indicator proves the header rendered — the button is absent
    // because membership is off, not because the shell failed to mount.
    expect(screen.getAllByText('Dharwad').length).toBeGreaterThanOrEqual(1);
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Go Premium' })).not.toBeInTheDocument(),
    );
  });

  it('renders mobile bottom navigation bar with Home, Materials, Properties, Services, Account', () => {
    render(<App />);
    const mobileNav = screen.getByRole('navigation', { name: 'Mobile Navigation' });
    expect(mobileNav).toBeInTheDocument();

    expect(screen.getByRole('link', { name: /Home/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Account/ })).toBeInTheDocument();
  });

  it('renders unknown route within AppShell layout', () => {
    const memoryRouter = createMemoryRouter(router.routes, {
      initialEntries: ['/non-existent-route'],
    });

    render(<RouterProvider router={memoryRouter} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('This page does not exist');
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
  });
});
