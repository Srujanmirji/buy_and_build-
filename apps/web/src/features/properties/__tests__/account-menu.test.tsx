import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { AccountMenu, initialsOf } from '../components/AccountMenu';
import * as sessionStore from '../../../shared/stores/session.store';

/** The avatar in the property header, and the account menu behind it. */
const SESSION = {
  user: { id: 'u1', name: 'Srujan Mirji', phone: '9876543210' },
  role: 'buyer',
} as unknown as sessionStore.Session;

function renderMenu(session = SESSION) {
  render(
    <MemoryRouter>
      <AccountMenu session={session} />
    </MemoryRouter>,
  );
}

describe('the account avatar', () => {
  afterEach(() => vi.restoreAllMocks());

  test('initials come from the first two words of the name', () => {
    expect(initialsOf('Srujan Mirji')).toBe('SM');
    expect(initialsOf('  asha  ')).toBe('A');
    expect(initialsOf('Ravi Kumar Patil')).toBe('RK');
    expect(initialsOf('')).toBe('');
  });

  test('opens on the name, the account pages, then My activity, and Escape returns to it', async () => {
    const user = userEvent.setup();
    renderMenu();
    const avatar = screen.getByRole('button', { name: 'Account menu for Srujan Mirji' });
    expect(avatar).toHaveTextContent('SM');
    expect(screen.queryByRole('link', { name: 'My listings' })).not.toBeInTheDocument();

    await user.click(avatar);

    expect(avatar).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Srujan Mirji')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Post Property/ })).toHaveAttribute('href', '/properties/post');
    expect(screen.getByRole('link', { name: 'My listings' })).toHaveAttribute('href', '/account/listings');
    const activity = screen.getByRole('list', { name: 'My activity' });
    expect([...activity.querySelectorAll('a')].map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Saved properties', '/account/saved'],
      ['Saved searches', '/account/searches'],
      ['My requirements', '/properties/requirements/mine'],
      ['Contacted properties', '/account/contacts'],
      ['Viewed properties', '/account/activity'],
    ]);

    await user.keyboard('{Escape}');
    expect(avatar).toHaveAttribute('aria-expanded', 'false');
    expect(avatar).toHaveFocus();
  });

  test('Sign out signs out', async () => {
    const user = userEvent.setup();
    const signOut = vi.spyOn(sessionStore, 'signOut').mockResolvedValue();
    renderMenu();

    await user.click(screen.getByRole('button', { name: /Account menu/ }));
    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(signOut).toHaveBeenCalled();
  });
});
