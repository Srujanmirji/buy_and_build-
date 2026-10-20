import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { RouteErrorBoundary } from '../components/RouteErrorBoundary';

/**
 * A production crash used to be invisible unless a user thought to mention
 * it. The route boundary reports it.
 */
function Explodes(): never {
  throw new Error('the grid blew up');
}

function renderCrash() {
  const router = createMemoryRouter([
    { path: '/', element: <Explodes />, errorElement: <RouteErrorBoundary /> },
  ]);
  render(<RouterProvider router={router} />);
}

describe('Crash reporting', () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.unstubAllGlobals());

  it('tells the server when a component crashes', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    // React logs the caught error itself; silence it so the run stays readable.
    vi.spyOn(console, 'error').mockImplementation(() => {});

    renderCrash();

    expect(fetchMock).toHaveBeenCalledWith('/v1/client-errors', expect.anything());
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.message).toBe('the grid blew up');
    expect(body.stack).toBeTruthy();
  });

  it('sends the path but never the query string', async () => {
    // A query string carries whatever the user typed into a search box.
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // A term no file path will contain: the stack trace carries the checkout's
    // path, and a word like "private" turns up in /private/tmp on macOS.
    window.history.replaceState({}, '', '/properties?q=zq7searchterm');

    renderCrash();

    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.path).toBe('/properties');
    expect(JSON.stringify(body)).not.toContain('zq7searchterm');
  });

  it('still shows the user an error page when reporting fails', async () => {
    // Reporting a crash must never cause one.
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    renderCrash();

    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });
});
