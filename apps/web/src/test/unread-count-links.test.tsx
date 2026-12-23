import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { BottomNav } from '../app/layouts/BottomNav';
import { Header } from '../app/layouts/Header';
import { MobileHeader } from '../app/layouts/MobileHeader';
import { PropertyHeader } from '../features/properties/components/PropertyHeader';
import * as notificationsApi from '../shared/api/notifications.api';
import { clearSession } from '../shared/stores/session.store';
import {
  resetUnreadNotificationsForTests,
  setUnreadNotifications,
} from '../shared/stores/unread-notifications.store';
import { signInAsBuyer } from './sessionTestUtils';

/** Push is off at launch, so the count on the account links is how a shop owner learns of an enquiry. */
function mockUnread(unreadCount: number) {
  return vi
    .spyOn(notificationsApi, 'fetchNotifications')
    .mockResolvedValue({ items: [], page: 1, limit: 1, hasMore: false, unreadCount });
}

function renderNavigation() {
  render(
    <MemoryRouter>
      <Header />
      <MobileHeader />
      <BottomNav />
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  clearSession();
  resetUnreadNotificationsForTests();
});

describe('the unread count on the account links', () => {
  it('is in the header, the phone header and the bottom bar, from one request', async () => {
    const fetchPage = mockUnread(2);
    signInAsBuyer();
    renderNavigation();

    for (const name of ['Test', 'My account', 'Account']) {
      const link = await screen.findByRole('link', {
        name: new RegExp(`^${name},\\s*2\\s*unread notifications$`),
      });
      expect(link).toHaveAttribute('href', '/account');
      expect(link).toHaveTextContent('2');
    }
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it('is recounted with one request when the tab comes back into view', async () => {
    const fetchPage = mockUnread(2);
    signInAsBuyer();
    renderNavigation();
    await screen.findByRole('link', { name: /^My account,\s*2\s*unread notifications$/ });

    fetchPage.mockResolvedValue({ items: [], page: 1, limit: 1, hasMore: false, unreadCount: 1 });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(
      await screen.findByRole('link', { name: /^My account,\s*1\s*unread notification$/ }),
    ).toBeInTheDocument();
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it('keeps what the inbox learned when an older count arrives after it', async () => {
    const fetchPage = mockUnread(2);
    const { id } = signInAsBuyer();
    renderNavigation();
    await screen.findByRole('link', { name: /^My account,\s*2\s*unread notifications$/ });

    type Page = Awaited<ReturnType<typeof notificationsApi.fetchNotifications>>;
    let answer: (page: Page) => void = () => undefined;
    fetchPage.mockReturnValue(new Promise<Page>((resolve) => (answer = resolve)));
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    act(() => setUnreadNotifications(id, 0));
    await act(async () => answer({ items: [], page: 1, limit: 1, hasMore: false, unreadCount: 2 }));

    expect(screen.queryByText(/unread/)).not.toBeInTheDocument();
  });

  it('is on the Properties header, which has an account menu of its own', async () => {
    mockUnread(2);
    signInAsBuyer();
    render(
      <MemoryRouter>
        <PropertyHeader />
      </MemoryRouter>,
    );

    const menu = await screen.findByRole('button', {
      name: /^Account menu for .+,\s*2\s*unread notifications$/,
    });
    await userEvent.click(menu);
    expect(
      screen.getByRole('link', { name: /^My account,\s*2\s*unread notifications$/ }),
    ).toHaveAttribute('href', '/account');
  });

  it('is absent when everything is read', async () => {
    const fetchPage = mockUnread(0);
    signInAsBuyer();
    renderNavigation();

    await waitFor(() => expect(fetchPage).toHaveBeenCalled());
    expect(screen.getByRole('link', { name: 'My account' })).not.toHaveTextContent(/\d/);
    expect(screen.getByRole('link', { name: 'Account' })).toBeInTheDocument();
  });

  it('is neither shown nor asked for when signed out', () => {
    const fetchPage = mockUnread(2);
    renderNavigation();

    expect(screen.queryByText(/unread/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument();
    expect(fetchPage).not.toHaveBeenCalled();
  });
});
