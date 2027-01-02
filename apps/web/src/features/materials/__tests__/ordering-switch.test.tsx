import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Footer } from '../../../app/layouts/Footer';
import { resetOrderingCache, setOrderingOpen } from '../../../shared/api/ordering.api';
import { clearSession, setSession } from '../../../shared/stores/session.store';
import { signInAsBuyer } from '../../../test/sessionTestUtils';
import CheckoutRoute from '../routes/CheckoutPage';

/** The admin's switch, as a buyer sees it: no cart until ordering is open. */
vi.mock('../../../shared/lib/materials-ordering', () => ({ MATERIALS_ORDERING: false }));

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock('../../../shared/api/api-origin', async (original) => ({
  ...(await original<typeof import('../../../shared/api/api-origin')>()),
  apiFetch,
}));

const answer = (isOpen: boolean) =>
  apiFetch.mockImplementation(async (path: string) =>
    path === '/v1/materials/ordering' ? Response.json({ isOpen }) : Response.json({}, { status: 503 }),
  );

const renderCheckout = () =>
  render(
    <MemoryRouter initialEntries={['/checkout']}>
      <Routes>
        <Route path="/checkout" element={<CheckoutRoute />} />
        <Route path="/materials" element={<p>the materials list</p>} />
      </Routes>
      <Footer />
    </MemoryRouter>,
  );

beforeEach(() => {
  resetOrderingCache();
  signInAsBuyer();
});
afterEach(() => {
  clearSession();
  resetOrderingCache();
});

describe('the ordering switch, for a buyer', () => {
  it('hides the cart link and the checkout while ordering is off', async () => {
    answer(false);
    renderCheckout();

    expect(await screen.findByText('the materials list')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Your cart' })).not.toBeInTheDocument();
  });

  it('shows both once ordering is on, without bouncing the buyer while it loads', async () => {
    answer(true);
    renderCheckout();
    expect(screen.getByRole('status', { name: 'Loading checkout' })).toBeInTheDocument();

    expect(await screen.findByTestId('checkout-empty')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Your cart' })).toHaveAttribute('href', '/checkout');
  });

  it('leaves both to a head admin who signs in as a buyer, and to no other staff', async () => {
    answer(false);
    setSession({ id: 'owner', isOnboarded: true } as never, 'buyer', ['head_admin']);
    const { unmount } = renderCheckout();
    expect(await screen.findByTestId('checkout-empty')).toBeInTheDocument();
    unmount();

    setSession({ id: 'owner', isOnboarded: true } as never, 'buyer', ['verifier']);
    renderCheckout();
    expect(await screen.findByText('the materials list')).toBeInTheDocument();
  });

  it('follows the switch without a reload', async () => {
    answer(false);
    renderCheckout();
    await screen.findByText('the materials list');

    act(() => setOrderingOpen(true));
    expect(screen.getByRole('link', { name: 'Your cart' })).toBeInTheDocument();
  });

  it('keeps the newer choice when an older answer arrives after it', async () => {
    let answerLate = (_response: Response) => {};
    apiFetch.mockImplementation(() => new Promise((resolve) => (answerLate = resolve)));
    renderCheckout();

    act(() => setOrderingOpen(true));
    await act(async () => answerLate(Response.json({ isOpen: false })));
    expect(screen.getByRole('link', { name: 'Your cart' })).toBeInTheDocument();
  });

  it('stays hidden when the setting cannot be read, and says so instead of leaving', async () => {
    apiFetch.mockRejectedValue(new TypeError('Failed to fetch'));
    renderCheckout();
    expect(await screen.findByRole('heading', { name: 'We cannot reach our servers' })).toBeInTheDocument();
    expect(screen.queryByText('the materials list')).not.toBeInTheDocument();
    expect(screen.queryByTestId('checkout-empty')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Your cart' })).not.toBeInTheDocument();
  });

  it('asks again from that page, and follows the answer', async () => {
    for (const isOpen of [true, false]) {
      resetOrderingCache();
      apiFetch.mockRejectedValue(new TypeError('Failed to fetch'));
      const { unmount } = renderCheckout();
      const retry = await screen.findByRole('button', { name: 'Try again' });
      answer(isOpen);
      await userEvent.setup().click(retry);
      expect(
        isOpen ? await screen.findByTestId('checkout-empty') : await screen.findByText('the materials list'),
      ).toBeInTheDocument();
      unmount();
    }
  });

  it('asks again on the next page after one failed request, without a reload', async () => {
    apiFetch.mockRejectedValue(new TypeError('Failed to fetch'));
    const { unmount } = renderCheckout();
    await screen.findByRole('button', { name: 'Try again' });
    unmount();

    answer(true);
    renderCheckout();
    expect(await screen.findByRole('link', { name: 'Your cart' })).toBeInTheDocument();
  });
});
