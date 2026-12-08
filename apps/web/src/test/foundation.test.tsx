import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from './appRouter';
import { LoadingFallback } from '../shared/components/LoadingFallback';
import { RouteErrorBoundary } from '../shared/components/RouteErrorBoundary';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { appRoutes } from './appRouter';
import { requestedHosts } from './premiumTestUtils';

describe('Task 01 — Frontend Foundation', () => {
  it('renders application without crashing', async () => {
    render(<App />);
    // The home route has a loader, so the first render is a tick away.
    await screen.findByRole('main');
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s.length).toBeGreaterThanOrEqual(1);
    expect(h1s[0]).toHaveTextContent(/Build better|Buy N Build/);
  });

  it('renders accessible unknown route not-found state', async () => {
    const memoryRouter = createMemoryRouter(appRoutes, {
      initialEntries: ['/unknown-unconfirmed-route'],
    });

    render(<RouterProvider router={memoryRouter} />);
    // The status comes from the catch-all route's loader now, so the screen
    // arrives a tick after the first render rather than during it.
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'This page does not exist',
    );
    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  it('renders accessible loading fallback state', () => {
    render(<LoadingFallback />);
    const status = screen.getByRole('status');
    expect(status).toBeInTheDocument();
    expect(status).toHaveAttribute('aria-live', 'polite');
  });

  it('renders accessible error boundary state when child throws', () => {
    const ProblemChild = () => {
      throw new Error('Test error');
    };

    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <RouterProvider
        router={createMemoryRouter([
          { path: '/', element: <ProblemChild />, errorElement: <RouteErrorBoundary /> },
        ])}
      />,
    );

    // The error must be announced assertively.
    expect(screen.getByTestId('error-unknown').parentElement).toHaveAttribute(
      'aria-live',
      'assertive',
    );
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();

    consoleError.mockRestore();
  });

  // This asserted zero fetches until the shell had to ask whether premium
  // membership is on sale — the header button and footer link cannot be hidden
  // without asking. What it actually guards is that nothing third-party is
  // contacted, which is still true.
  it('contacts no third-party host on render', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<App />);

    expect(requestedHosts(fetchSpy)).toEqual(
      requestedHosts(fetchSpy).map(() => 'same-origin'),
    );
    fetchSpy.mockRestore();
  });
});
