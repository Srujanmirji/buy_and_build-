import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import App from '../root';
import RequireAdminLayout from '../app/guards/RequireAdminLayout';
import { ADMIN_ACTIVITY_KEY } from '../app/guards/StaffSessionWatch';
import { clearSession, getSession } from '../shared/stores/session.store';
import { signInAsAdmin } from './sessionTestUtils';

/** The admin area ends a session that nobody has used for 30 minutes. */
const MINUTE = 60_000;

const server = vi.fn(async (path: string) =>
  path === '/v1/auth/logout'
    ? new Response(null, { status: 204 })
    : new Response('{}', { status: 200 }),
);
const logouts = () => server.mock.calls.filter(([path]) => path === '/v1/auth/logout').length;

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  clearSession();
  server.mockClear();
  vi.stubGlobal('fetch', server);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function SignInPage() {
  return <p>Sign-in page {useLocation().search}</p>;
}

async function openAdmin() {
  signInAsAdmin();
  render(
    <MemoryRouter initialEntries={['/admin?tab=users']}>
      <Routes>
        <Route element={<App />}>
          <Route element={<RequireAdminLayout />}>
            <Route path="/admin" element={<input aria-label="Note" />} />
          </Route>
          <Route path="/auth" element={<SignInPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  await pass(0);
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const type = (text: string) =>
  fireEvent.input(screen.getByLabelText('Note'), { target: { value: text } });
const sleep = (ms: number) => vi.setSystemTime(Date.now() + ms);

describe('an admin area nobody is using', () => {
  test('ends the session after 30 minutes and not at 29', async () => {
    await openAdmin();
    await pass(29 * MINUTE);
    expect(logouts()).toBe(0);
    expect(getSession()).not.toBeNull();

    await pass(MINUTE);
    expect(logouts()).toBe(1);
    expect(getSession()).toBeNull();
  });

  test('keeps the session while somebody is using it', async () => {
    await openAdmin();
    await pass(20 * MINUTE);
    fireEvent.keyDown(document.body, { key: 'a' });
    await pass(20 * MINUTE);
    expect(logouts()).toBe(0);
  });

  test('keeps the session while another tab is in use', async () => {
    await openAdmin();
    await pass(20 * MINUTE);
    localStorage.setItem(ADMIN_ACTIVITY_KEY, String(Date.now()));
    await pass(20 * MINUTE);
    expect(logouts()).toBe(0);
  });

  test('ends it as soon as a sleeping computer wakes', async () => {
    await openAdmin();
    sleep(31 * MINUTE);
    await act(async () => void fireEvent(document, new Event('visibilitychange')));
    expect(logouts()).toBe(1);
    expect(getSession()).toBeNull();
  });

  test('does not count the first movement after a long sleep as use', async () => {
    await openAdmin();
    sleep(31 * MINUTE);
    await act(async () => void fireEvent.pointerMove(document.body));
    expect(logouts()).toBe(1);
  });

  test('keeps typed text on screen with sign-in over it, and lasts after signing in again', async () => {
    await openAdmin();
    type('two loads of sand');
    await pass(30 * MINUTE);
    expect(screen.getByRole('dialog', { name: 'Sign in again to carry on' })).toHaveAttribute(
      'open',
    );
    expect(screen.getByLabelText('Note')).toHaveValue('two loads of sand');

    await pass(5 * MINUTE);
    act(() => void signInAsAdmin());
    await pass(MINUTE);
    expect(logouts()).toBe(1);
    expect(getSession()).not.toBeNull();
    expect(screen.getByLabelText('Note')).toHaveValue('two loads of sand');
  });

  test('with nothing typed, goes to the sign-in page, which returns to the same address', async () => {
    await openAdmin();
    await pass(30 * MINUTE);
    expect(
      screen.getByText(`Sign-in page ?redirect=${encodeURIComponent('/admin?tab=users')}`),
    ).toBeInTheDocument();
  });

  test('a sign-out the server did not get is sent again', async () => {
    await openAdmin();
    server.mockImplementationOnce(() => Promise.reject(new TypeError('offline')));
    await pass(30 * MINUTE);
    expect(getSession()).toBeNull();

    await act(async () => void window.dispatchEvent(new Event('online')));
    expect(logouts()).toBe(2);
  });
});
