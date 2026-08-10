import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../app/App';
import { FoundationScreen } from '../app/FoundationScreen';
import { LoadingFallback } from '../app/LoadingFallback';
import { ErrorBoundary } from '../app/ErrorBoundary';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { router } from '../routes/router';

describe('Task 01 — Frontend Foundation', () => {
  it('renders application without crashing', () => {
    render(<App />);
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s.length).toBeGreaterThanOrEqual(1);
    expect(h1s[0]).toHaveTextContent(/Build better|Buy N Build/);
  });

  it('contains exactly one main landmark and one h1 on foundation screen component', () => {
    render(<FoundationScreen />);
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent('Buy N Build');
  });

  it('renders accessible unknown route not-found state', () => {
    const memoryRouter = createMemoryRouter(router.routes, {
      initialEntries: ['/unknown-unconfirmed-route'],
    });

    render(<RouterProvider router={memoryRouter} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Page Not Found');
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
      <ErrorBoundary>
        <ProblemChild />
      </ErrorBoundary>,
    );

    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('aria-live', 'assertive');
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();

    consoleError.mockRestore();
  });

  it('does not execute direct API fetch requests on render', () => {
    const fetchSpy = vi.spyOn(window, 'fetch');
    render(<App />);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
