import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import type { Notification, NotificationPage } from '@buybuild/contracts/types';
import * as notificationsApi from '../../../shared/api/notifications.api';
import * as savedSearchesApi from '../../../shared/api/saved-searches.api';
import { appRoutes } from '../../../test/appRouter';
import { signInAsBuyer } from '../../../test/sessionTestUtils';
import { clearSession } from '../../../shared/stores/session.store';
import { resetUnreadNotificationsForTests } from '../../../shared/stores/unread-notifications.store';

/** The website's inbox: what the API recorded used to reach only the app. */
const EXPIRING: Notification = {
  id: '00000000-0000-4000-8000-000000000001',
  kind: 'listing_expiry_reminder',
  title: 'Your listing expires in 7 days',
  body: '2 BHK in Vidyanagar comes down on 24 Dec unless you keep it live.',
  link: '/sell/listed',
  createdAt: '2026-12-17T09:30:00.000Z',
  readAt: null,
};
const MATCH: Notification = {
  id: '00000000-0000-4000-8000-000000000002',
  kind: 'saved_search_match',
  title: '3 new homes match your search',
  body: 'Flats to rent in Hubballi.',
  link: '/account/searches',
  createdAt: '2026-12-16T09:30:00.000Z',
  readAt: '2026-12-16T10:00:00.000Z',
};

function page(items: Notification[], extra: Partial<NotificationPage> = {}): NotificationPage {
  return {
    items,
    page: 1,
    limit: 20,
    hasMore: false,
    unreadCount: items.filter((item) => item.readAt === null).length,
    ...extra,
  };
}

function renderAt(path: string) {
  render(<RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: [path] })} />);
}

afterEach(() => {
  vi.restoreAllMocks();
  clearSession();
  resetUnreadNotificationsForTests();
});

describe('the notifications inbox', () => {
  test('lists notifications newest first, with time, and opens each on a real website page', async () => {
    signInAsBuyer();
    vi.spyOn(notificationsApi, 'fetchNotifications').mockResolvedValue(page([EXPIRING, MATCH]));
    renderAt('/account/notifications');

    const list = within(await screen.findByTestId('notifications'));
    const [first, second] = list.getAllByRole('article');
    expect(within(first!).getByRole('heading')).toHaveTextContent('New' + EXPIRING.title);
    expect(within(first!).getByText(EXPIRING.body)).toBeInTheDocument();
    expect(first!.querySelector('time')).toHaveAttribute('dateTime', EXPIRING.createdAt);
    // The expiry reminder's /sell/listed is an app path; on the site it is My listings.
    expect(within(first!).getByRole('link', { name: `Open: ${EXPIRING.title}` })).toHaveAttribute('href', '/account/listings');
    expect(within(second!).getByRole('link', { name: `Open: ${MATCH.title}` })).toHaveAttribute('href', '/account/searches');
    expect(within(second!).queryByText('New')).not.toBeInTheDocument();
  });

  test('shows the unread count in the account menu and clears it as notifications are read', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(notificationsApi, 'fetchNotifications').mockResolvedValue(page([EXPIRING, MATCH]));
    const markRead = vi.spyOn(notificationsApi, 'markNotificationRead').mockResolvedValue();
    renderAt('/account/notifications');

    const menu = within(await screen.findByRole('navigation', { name: 'Account' }));
    expect(await menu.findByRole('link', { name: /^Notifications,\s*1\s*unread$/ })).toHaveAttribute('aria-current', 'page');

    await user.click(await screen.findByRole('button', { name: `Mark as read: ${EXPIRING.title}` }));

    expect(markRead).toHaveBeenCalledWith(EXPIRING.id);
    await waitFor(() => expect(menu.getByRole('link', { name: 'Notifications' })).toBeInTheDocument());
    expect(screen.queryByText('New')).not.toBeInTheDocument();
  });

  test('two quick marks in one render each lower the count', async () => {
    signInAsBuyer();
    const second = { ...MATCH, readAt: null };
    vi.spyOn(notificationsApi, 'fetchNotifications').mockResolvedValue(page([EXPIRING, second]));
    vi.spyOn(notificationsApi, 'markNotificationRead').mockResolvedValue();
    renderAt('/account/notifications');

    const menu = within(await screen.findByRole('navigation', { name: 'Account' }));
    expect(await menu.findByRole('link', { name: /^Notifications,\s*2\s*unread$/ })).toBeInTheDocument();
    const first = await screen.findByRole('button', { name: `Mark as read: ${EXPIRING.title}` });
    const other = screen.getByRole('button', { name: `Mark as read: ${second.title}` });
    // Both handlers run before React re-renders, as a fast double tap can.
    act(() => {
      first.click();
      other.click();
    });

    await waitFor(() => expect(menu.getByRole('link', { name: 'Notifications' })).toBeInTheDocument());
  });

  test('recounts unread notifications when the tab comes back into view', async () => {
    signInAsBuyer();
    vi.spyOn(savedSearchesApi, 'fetchSavedSearches').mockResolvedValue([]);
    const fetchPage = vi.spyOn(notificationsApi, 'fetchNotifications').mockResolvedValue(page([EXPIRING]));
    renderAt('/account/searches');

    const menu = within(await screen.findByRole('navigation', { name: 'Account' }));
    expect(await menu.findByRole('link', { name: /^Notifications,\s*1\s*unread$/ })).toBeInTheDocument();

    fetchPage.mockResolvedValue(page([EXPIRING], { unreadCount: 3 }));
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(await menu.findByRole('link', { name: /^Notifications,\s*3\s*unread$/ })).toBeInTheDocument();
  });

  test('marks everything read at once', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    vi.spyOn(notificationsApi, 'fetchNotifications').mockResolvedValue(page([EXPIRING, { ...MATCH, readAt: null }]));
    const markAll = vi.spyOn(notificationsApi, 'markAllNotificationsRead').mockResolvedValue();
    renderAt('/account/notifications');

    await user.click(await screen.findByRole('button', { name: 'Mark all as read' }));

    expect(markAll).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByText('New')).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).not.toBeInTheDocument();
  });

  test('loads older notifications on request', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    const fetchPage = vi
      .spyOn(notificationsApi, 'fetchNotifications')
      .mockImplementation(async (number = 1, limit = 20) =>
        limit === 1 ? page([EXPIRING]) : number === 1 ? page([EXPIRING], { hasMore: true }) : page([MATCH], { page: 2 }),
      );
    renderAt('/account/notifications');

    await user.click(await screen.findByRole('button', { name: 'Show older notifications' }));

    expect(await screen.findByText(MATCH.title)).toBeInTheDocument();
    expect(fetchPage).toHaveBeenCalledWith(2, 20);
    expect(screen.queryByRole('button', { name: 'Show older notifications' })).not.toBeInTheDocument();
  });

  test('says what will arrive when there is nothing yet', async () => {
    signInAsBuyer();
    vi.spyOn(notificationsApi, 'fetchNotifications').mockResolvedValue(page([]));
    renderAt('/account/notifications');

    expect(await screen.findByText(/Nothing yet/)).toBeInTheDocument();
  });

  test('offers a retry when the inbox cannot load', async () => {
    const user = userEvent.setup();
    signInAsBuyer();
    // The count in the header is a request of its own, so fail every one until the retry.
    const fetchPage = vi
      .spyOn(notificationsApi, 'fetchNotifications')
      .mockRejectedValue(new Error('Could not load your notifications.'));
    renderAt('/account/notifications');

    const retry = await screen.findByRole('button', { name: 'Try again' });
    fetchPage.mockResolvedValue(page([MATCH]));
    await user.click(retry);

    expect(await screen.findByText(MATCH.title)).toBeInTheDocument();
  });

  test('saved searches point at the inbox, where their alerts now arrive', async () => {
    signInAsBuyer();
    vi.spyOn(notificationsApi, 'fetchNotifications').mockResolvedValue(page([]));
    vi.spyOn(savedSearchesApi, 'fetchSavedSearches').mockResolvedValue([]);
    renderAt('/account/searches');

    const section = within(await screen.findByRole('region', { name: 'Saved searches' }));
    expect(section.getByRole('link', { name: 'Notifications' })).toHaveAttribute('href', '/account/notifications');
  });
});
