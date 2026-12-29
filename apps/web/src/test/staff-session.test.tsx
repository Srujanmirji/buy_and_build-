import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import App from '../root';
import { apiFetch } from '../shared/api/api-origin';
import * as otp from '../shared/api/otp-auth.api';
import RequireAdminLayout from '../app/guards/RequireAdminLayout';
import { ADMIN_ACTIVITY_KEY, clearSession, getSession } from '../shared/stores/session.store';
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
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function SignInPage() {
  return <p>Sign-in page {useLocation().search}</p>;
}

const AdminPage = () => (
  <>
    <input aria-label="Note" />
    <PayOut />
  </>
);

/** Disabled while its request waits, as the admin area's own buttons are. */
function PayOut() {
  const [isBusy, setBusy] = useState(false);
  const send = () => {
    setBusy(true);
    void apiFetch('/v1/admin/payouts', { method: 'POST' }).finally(() => setBusy(false));
  };
  return (
    <button type="button" disabled={isBusy} onClick={send}>
      Pay out
    </button>
  );
}

async function openAdmin() {
  signInAsAdmin();
  render(
    <MemoryRouter initialEntries={['/admin?tab=users']}>
      <Routes>
        <Route element={<App />}>
          <Route element={<RequireAdminLayout />}>
            <Route path="/admin" element={<AdminPage />} />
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

  test('ends it when the page is closed and opened again 30 minutes later', async () => {
    localStorage.setItem(ADMIN_ACTIVITY_KEY, String(Date.now() - 31 * MINUTE));
    await openAdmin();
    expect(logouts()).toBe(1);
    expect(getSession()).toBeNull();
  });

  test('a new session is not ended by when the last one was used', async () => {
    localStorage.setItem(ADMIN_ACTIVITY_KEY, String(Date.now() - 31 * MINUTE));
    clearSession();
    await openAdmin();
    expect(logouts()).toBe(0);
    expect(getSession()).not.toBeNull();
  });

  test('does not count the first movement after a long sleep as use', async () => {
    await openAdmin();
    sleep(31 * MINUTE);
    await act(async () => void fireEvent.pointerMove(document.body));
    expect(logouts()).toBe(1);
  });

  test('puts the page out of sight behind the sign-in, and brings it back with what was typed', async () => {
    await openAdmin();
    type('two loads of sand');
    await pass(30 * MINUTE);
    expect(screen.getByRole('dialog', { name: 'Sign in again to carry on' })).toHaveAttribute(
      'open',
    );
    expect(screen.getByLabelText('Note')).not.toBeVisible();

    await pass(5 * MINUTE);
    act(() => void signInAsAdmin());
    await pass(MINUTE);
    expect(logouts()).toBe(1);
    expect(getSession()).not.toBeNull();
    expect(screen.getByLabelText('Note')).toBeVisible();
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

describe('a change that needs a recent sign-in', () => {
  const PHONE = '+919876543210';
  const session = (id: string) => ({
    user: {
      id,
      phone: PHONE,
      fullName: 'Ops Admin',
      role: 'admin',
      buyerRole: null,
      isOnboarded: true,
    },
    onboardingRequired: false,
    token: null,
  });
  const changes = () => server.mock.calls.filter(([path]) => path === '/v1/admin/payouts').length;

  async function refuseChange(signsInAs = 'user-admin-1') {
    vi.spyOn(otp, 'sendPhoneOtp').mockResolvedValue(undefined);
    vi.spyOn(otp, 'verifyPhoneOtp').mockResolvedValue(session(signsInAs) as never);
    await openAdmin();
    act(() => void signInAsAdmin({ phone: PHONE }));
    type('two loads of sand');
    server.mockImplementationOnce(async () =>
      Response.json(
        { type: 'about:blank', title: 'Forbidden', status: 403, code: 'STAFF_SIGN_IN_AGAIN' },
        { status: 403 },
      ),
    );
    const answer = vi.fn<(status: number) => void>();
    await act(async () => {
      void apiFetch('/v1/admin/payouts', { method: 'POST' }).then((response) =>
        answer(response.status),
      );
      await vi.advanceTimersByTimeAsync(0);
    });
    return answer;
  }

  async function signInInDialog() {
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Continue' })));
    await act(
      async () =>
        void fireEvent.change(screen.getByRole('textbox', { name: 'Digit 1' }), {
          target: { value: '123456' },
        }),
    );
    await pass(0);
  }

  const dialog = () => screen.queryByRole('dialog', { name: 'Confirm it is you' });

  test('asks for a code at the signed-in number, then sends it again with the page as it was', async () => {
    const answer = await refuseChange();
    expect(dialog()).toHaveAttribute('open');
    expect(screen.getByLabelText('Phone number')).toHaveValue('9876543210');
    expect(screen.queryByText(/New here/)).not.toBeInTheDocument();

    await signInInDialog();

    expect(answer).toHaveBeenCalledWith(200);
    expect(changes()).toBe(2);
    // Not remembered: it must not outlast a sign-in that ends with the browser.
    expect(vi.mocked(otp.verifyPhoneOtp).mock.lastCall).toContain(false);
    expect(dialog()).not.toBeInTheDocument();
    expect(screen.getByLabelText('Note')).toHaveValue('two loads of sand');
  });

  test('can be asked a second time', async () => {
    await refuseChange();
    await signInInDialog();
    server.mockImplementationOnce(async () =>
      Response.json(
        { status: 403, title: 'Forbidden', type: 'about:blank', code: 'STAFF_SIGN_IN_AGAIN' },
        { status: 403 },
      ),
    );
    await act(async () => {
      void apiFetch('/v1/admin/payouts', { method: 'POST' });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  test('is not sent again when the window is closed', async () => {
    const answer = await refuseChange();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Close' })));
    await pass(0);

    expect(answer).toHaveBeenCalledWith(403);
    expect(changes()).toBe(1);
  });

  test('gives the keyboard back to the button that was pressed', async () => {
    await openAdmin();
    server.mockImplementationOnce(async () =>
      Response.json({ status: 403, code: 'STAFF_SIGN_IN_AGAIN' }, { status: 403 }),
    );
    const button = screen.getByRole('button', { name: 'Pay out' });
    button.focus();
    await act(async () => {
      fireEvent.click(button);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(dialog()).toHaveAttribute('open');

    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Close' })));
    await pass(0);
    expect(button).toBeEnabled();
    expect(button).toHaveFocus();
  });

  test('is not sent again for a different person', async () => {
    const answer = await refuseChange('user-admin-2');
    await signInInDialog();

    expect(answer).toHaveBeenCalledWith(403);
    expect(changes()).toBe(1);
    expect(screen.getByLabelText('Note')).toHaveValue('');
  });

  test('gives up the change if the session ends while it is being asked', async () => {
    const answer = await refuseChange();
    await pass(30 * MINUTE);

    expect(answer).toHaveBeenCalledWith(403);
    expect(dialog()).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Sign in again to carry on' })).toHaveAttribute(
      'open',
    );
  });
});
