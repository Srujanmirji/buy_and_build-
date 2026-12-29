import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { RouteErrorBoundary } from '../components/RouteErrorBoundary';
import { watchWindowErrors } from '../api/report-error';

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

  it('names the build the page came from', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('VITE_WEB_VERSION', 'abc1234def56');
    vi.spyOn(console, 'error').mockImplementation(() => {});

    renderCrash();
    vi.unstubAllEnvs();

    expect(fetchMock.mock.calls[0]![1].headers['X-Web-Version']).toBe('abc1234def56');
  });

  it('names no build when the commit is not known', () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    renderCrash();

    expect(fetchMock.mock.calls[0]![1].headers).not.toHaveProperty('X-Web-Version');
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

describe('Errors outside a page crash', () => {
  afterEach(() => vi.unstubAllGlobals());

  const fault = (frame: string, message = 'late timer broke') =>
    Object.assign(new Error(message), { stack: `Error: ${message}\n    at run (${frame}:3:7)` });

  it("reports a few of this site's own faults, without noise or query strings", () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('down'));
    vi.stubGlobal('fetch', fetchMock);
    const target = new EventTarget();
    watchWindowErrors(target);
    const own = `${window.location.origin}/assets/app.js?q=zq7searchterm`;
    const reject = (reason: unknown) =>
      target.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }));
    const raise = (error: unknown) =>
      target.dispatchEvent(Object.assign(new Event('error'), { error }));

    raise(undefined);
    raise(fault('chrome-extension://abc/content.js'));
    reject(Object.assign(fault(own), { name: 'AbortError' }));
    reject(Object.assign(new TypeError('Failed to fetch'), { stack: own }));
    expect(fetchMock).not.toHaveBeenCalled();

    raise(fault(own));
    for (let i = 0; i < 5; i += 1) reject(fault(own));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const body = fetchMock.mock.calls[0]![1].body as string;
    expect(body).toContain('/assets/app.js:3:7');
    expect(body).not.toContain('zq7searchterm');
  });
});
