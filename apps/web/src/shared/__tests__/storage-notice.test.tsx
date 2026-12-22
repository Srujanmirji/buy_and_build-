import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { openCookieSettings, StorageNotice } from '../components/StorageNotice';

const COOKIE_CONSENT_KEY = 'buybuild_cookie_consent_v1';

describe('StorageNotice', () => {
  beforeEach(() => {
    localStorage.removeItem(COOKIE_CONSENT_KEY);
  });

  it('offers accept, reject and settings choices with a privacy link', () => {
    render(
      <MemoryRouter>
        <StorageNotice />
      </MemoryRouter>,
    );

    expect(screen.getByRole('complementary', { name: 'Cookie consent' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept all' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject optional' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cookie settings' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy details' })).toHaveAttribute(
      'href',
      '/privacy#cookies',
    );
  });

  it('rejects optional cookies and remembers the choice', async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <MemoryRouter>
        <StorageNotice />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Reject optional' }));

    expect(screen.queryByRole('complementary', { name: 'Cookie consent' })).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(COOKIE_CONSENT_KEY) ?? '{}')).toMatchObject({
      version: 1,
      analytics: false,
    });

    unmount();
    render(
      <MemoryRouter>
        <StorageNotice />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('complementary', { name: 'Cookie consent' })).not.toBeInTheDocument();
  });

  it('accepts all optional cookie categories', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <StorageNotice />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Accept all' }));

    expect(JSON.parse(localStorage.getItem(COOKIE_CONSENT_KEY) ?? '{}')).toMatchObject({
      analytics: true,
    });
  });

  it('saves granular settings and can reopen them later', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <StorageNotice />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Cookie settings' }));

    expect(screen.getByRole('dialog', { name: 'Cookie settings' })).toHaveTextContent(
      'Always active',
    );
    await user.click(screen.getByRole('checkbox', { name: /analytics cookies/i }));
    await user.click(screen.getByRole('button', { name: 'Save preferences' }));

    expect(JSON.parse(localStorage.getItem(COOKIE_CONSENT_KEY) ?? '{}')).toMatchObject({
      analytics: true,
    });

    act(() => openCookieSettings());
    expect(screen.getByRole('dialog', { name: 'Cookie settings' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /analytics cookies/i })).toBeChecked();
    // We run no marketing cookies, so there is nothing to choose.
    expect(screen.queryByText(/marketing/i)).not.toBeInTheDocument();
  });

  it('does not ask again when the saved choice is from before marketing was removed', () => {
    localStorage.setItem(
      COOKIE_CONSENT_KEY,
      JSON.stringify({ version: 1, analytics: true, marketing: true, updatedAt: '2026-12-01T00:00:00.000Z' }),
    );
    render(
      <MemoryRouter>
        <StorageNotice />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('complementary', { name: 'Cookie consent' })).not.toBeInTheDocument();
  });
});
