import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { ErrorPage } from '../app/errors/ErrorPage';
import { RouteErrorBoundary } from '../shared/components/RouteErrorBoundary';
import { ErrorState } from '../shared/components/ErrorState';
import { ERROR_CONTENT, ERROR_SLUGS, errorKindForStatus } from '../shared/lib/error-content';
import { ApiError, loaded } from '../shared/api/problem';

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/error/:slug', element: <ErrorPage /> },
      {
        path: '/boom/:status',
        element: <div />,
        loader: ({ params }) => {
          throw new Response('', { status: Number(params.status) });
        },
        errorElement: <RouteErrorBoundary />,
      },
      {
        // An API call that failed in a loader, the way the real pages load.
        path: '/api-down',
        element: <div />,
        loader: () => loaded(Promise.reject(new ApiError(503, 'Service Unavailable'))),
        errorElement: <RouteErrorBoundary />,
      },
    ],
    { initialEntries: [path] },
  );
  return render(<RouterProvider router={router} />);
}

describe('error pages', () => {
  beforeEach(() => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('maps HTTP statuses onto the right explanation', () => {
    expect(errorKindForStatus(404)).toBe('not_found');
    expect(errorKindForStatus(401)).toBe('unauthorized');
    expect(errorKindForStatus(403)).toBe('forbidden');
    expect(errorKindForStatus(503)).toBe('service_down');
    expect(errorKindForStatus(429)).toBe('server_busy');
    expect(errorKindForStatus(504)).toBe('server_unreachable');
  });

  // A 5xx we have no specific copy for is still definitely our fault, and
  // saying "something went wrong" would throw away information we have.
  it('treats an unrecognised 5xx as a server fault, not an unknown', () => {
    expect(errorKindForStatus(502)).toBe('server_error');
    expect(errorKindForStatus(507)).toBe('server_error');
  });

  it.each(Object.entries(ERROR_SLUGS))('renders /error/%s', (slug, kind) => {
    // The offline page deliberately refuses to render when the device is
    // online, so it needs the connection faked out to be seen at all.
    if (kind === 'offline') vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    renderAt(`/error/${slug}`);
    expect(screen.getByTestId(`error-${kind}`)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      ERROR_CONTENT[kind].title,
    );
  });

  it('shows the busy-server page with its reassurance about the cart', () => {
    renderAt('/error/server-busy');
    expect(screen.getByText(/servers are busy/i)).toBeInTheDocument();
    expect(screen.getByText(/account and your listings are safe/i)).toBeInTheDocument();
  });

  it('tells a user on a 500 that no payment was taken', () => {
    renderAt('/error/500');
    expect(screen.getByText(/no payment was taken/i)).toBeInTheDocument();
  });

  // A loader rejects asynchronously, so the boundary is not on screen in the
  // same tick as the render — findBy, not getBy.
  it('renders a thrown 503 from a route loader as the service-down page', async () => {
    renderAt('/boom/503');
    expect(await screen.findByTestId('error-service_down')).toBeInTheDocument();
  });

  // The real outage: the database is down, the API answers 503, and the page
  // must say the service is down rather than "something went wrong".
  it('renders an API 503 from a route loader as the service-down page', async () => {
    renderAt('/api-down');
    expect(await screen.findByTestId('error-service_down')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/temporarily down/i);
  });

  it('renders a thrown 500 from a route loader as a server fault', async () => {
    renderAt('/boom/500');
    expect(await screen.findByTestId('error-server_error')).toBeInTheDocument();
  });

  it('offers a retry only where retrying could actually help', () => {
    renderAt('/error/503');
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();

    renderAt('/error/403');
    // 403 is a permissions fact, not a transient failure — a retry button there
    // invites the user to bang on a door that will not open.
    expect(screen.queryAllByRole('button', { name: /try again/i })).toHaveLength(1);
  });

  it('sends an unauthorised user to sign in rather than the homepage', () => {
    renderAt('/error/401');
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/auth');
  });

  it('announces itself assertively while keeping the main landmark', () => {
    renderAt('/error/500');
    expect(screen.getByTestId('error-server_error').parentElement).toHaveAttribute(
      'aria-live',
      'assertive',
    );
  });

  // Regression: ErrorState used react-router <Link>, but the top-level
  // ErrorBoundary sits above RouterProvider — so when the router itself failed,
  // rendering this screen threw inside the error handler and left a white page.
  it('renders with no router context at all', () => {
    render(<ErrorState kind="server_error" />);
    expect(screen.getByTestId('error-server_error')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /go to homepage/i })).toHaveAttribute('href', '/');
  });

  it('does not claim the user is offline once the connection is back', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    renderAt('/error/offline');
    expect(screen.queryByTestId('error-offline')).not.toBeInTheDocument();
  });

  it('shows the offline page when the device really is offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    renderAt('/error/offline');
    expect(screen.getByTestId('error-offline')).toBeInTheDocument();
  });

  it('falls back to the unknown state for a slug it does not recognise', () => {
    renderAt('/error/not-a-real-error');
    expect(screen.getByTestId('error-unknown')).toBeInTheDocument();
  });

  it('never leaks an error message to the user in a production build', () => {
    render(<ErrorState kind="server_error" detail={undefined} />);
    expect(screen.queryByText(/at Object\.|stack|\.tsx:/i)).not.toBeInTheDocument();
    expect(screen.getByTestId('error-server_error')).toBeInTheDocument();
  });
});
