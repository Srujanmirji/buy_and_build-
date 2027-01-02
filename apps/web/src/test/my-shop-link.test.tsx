import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProfessionalOnboardingMenu } from '../app/layouts/ProfessionalOnboardingMenu';
import { AccountLayout } from '../features/account/routes/AccountLayout';
import { SellerPage } from '../features/seller/routes/SellerPage';
import { resetApprovedSellerForTests } from '../shared/hooks/use-is-approved-seller';
import { setSession } from '../shared/stores/session.store';

/**
 * An approved seller's way to his own shop. There was none: he had to press
 * "Become a Seller" again and find the link there.
 */
const application = (status: string) => ({
  referenceNumber: 'SEL-2026-0001',
  status,
  sellerTypes: ['materials'],
  businessName: 'Ravi Traders',
  submittedAt: '2026-12-19T10:00:00.000Z',
  reviewerFeedback: status === 'more_info_required' ? 'The GST certificate is blurred.' : null,
});

const BOUGHT = {
  id: '00000000-0000-4000-8000-000000000001',
  orderCode: 'BNB-A',
  status: 'delivered',
  items: [],
  deliveryName: 'Ravi',
  deliveryPhone: '9800000001',
  deliveryPincode: '580020',
  deliveryAddress: 'Dharwad',
  deliverySlot: 'Tomorrow, 8 AM – 12 PM',
  subtotalPaise: 100,
  gstPaise: 18,
  deliveryPaise: 0,
  totalPaise: 118,
  paymentStatus: 'paid',
  placedAt: '2026-12-30T10:00:00.000Z',
};

let asked = 0;
function answer(body: unknown, { bought = 0, sold = 0 } = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request) => {
      const path = String(input);
      if (path.includes('/v1/materials/ordering')) return Response.json({ isOpen: false });
      if (path.includes('/v1/seller/orders')) {
        const counts = { placed: 0, confirmed: 0, dispatched: 0, delivered: sold, cancelled: 0 };
        return Response.json({ items: [], total: sold, page: 1, limit: 1, counts });
      }
      if (path.endsWith('/v1/orders')) return Response.json(Array.from({ length: bought }, () => BOUGHT));
      if (!path.includes('/v1/seller/applications/mine')) return Response.json({ items: [], unreadCount: 0 });
      asked += 1;
      return Response.json(body);
    }),
  );
}

beforeEach(() => {
  asked = 0;
  resetApprovedSellerForTests();
  setSession({ id: 'user-1', name: 'Ravi', isOnboarded: true } as never, 'buyer');
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const renderMenu = () =>
  render(
    <MemoryRouter>
      <ProfessionalOnboardingMenu />
    </MemoryRouter>,
  );

describe('My shop', () => {
  it('takes the place of "Become a Seller" in the menu, asked only once the menu opens', async () => {
    answer(application('approved'));
    renderMenu();
    expect(asked).toBe(0);

    await userEvent.setup().click(screen.getByText(/List my business or service/));
    expect(await screen.findByRole('link', { name: 'My shop' })).toHaveAttribute('href', '/seller/materials');
    expect(screen.queryByRole('link', { name: 'Become a Seller' })).not.toBeInTheDocument();
  });

  it('is not shown to anybody else', async () => {
    for (const body of [null, application('submitted')]) {
      resetApprovedSellerForTests();
      answer(body);
      asked = 0;
      const { unmount } = renderMenu();
      await userEvent.setup().click(screen.getByText(/List my business or service/));
      await waitFor(() => expect(asked).toBe(1));
      expect(screen.getByRole('link', { name: 'Become a Seller' })).toHaveAttribute('href', '/seller');
      expect(screen.queryByRole('link', { name: 'My shop' })).not.toBeInTheDocument();
      unmount();
    }
  });

  it('is second in the account menu', async () => {
    answer(application('approved'));
    render(
      <MemoryRouter initialEntries={['/account']}>
        <AccountLayout />
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', { name: 'Account' });
    await within(nav).findByRole('link', { name: 'My shop' });
    const names = within(nav).getAllByRole('link').map((link) => link.textContent);
    expect(names.slice(0, 3)).toEqual(['Overview', 'My shop', 'Notifications']);
  });
});

describe('the links to orders, once ordering is closed again', () => {
  const renderAccount = (path = '/account') =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <AccountLayout />
      </MemoryRouter>,
    );

  it('stay for a buyer who has ordered', async () => {
    answer(null, { bought: 1 });
    renderAccount();
    expect(await screen.findByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/account/orders');
  });

  it('are not shown to a buyer who never did', async () => {
    answer(null);
    renderAccount();
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).endsWith('/v1/orders'))).toBe(true));
    expect(screen.queryByRole('link', { name: 'Orders' })).not.toBeInTheDocument();
  });

  it('stay under a buyer who is on the orders page, whatever the answer', async () => {
    answer(null);
    renderAccount('/account/orders');
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).endsWith('/v1/orders'))).toBe(true));
    expect(screen.getByRole('link', { name: 'Orders' })).toBeInTheDocument();
  });

  const ordersAsked = () =>
    vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('/v1/orders')).length;

  it('are asked for again on the next account page after a failed request, and only until answered', async () => {
    answer(null, { bought: 1 });
    const server = vi.mocked(fetch).getMockImplementation()!;
    let isDown = true;
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      if (isDown && String(input).endsWith('/v1/orders')) throw new TypeError('Failed to fetch');
      return server(input, init);
    });
    const user = userEvent.setup();
    renderAccount();
    await waitFor(() => expect(ordersAsked()).toBe(1));
    expect(screen.queryByRole('link', { name: 'Orders' })).not.toBeInTheDocument();

    isDown = false;
    await user.click(screen.getByRole('link', { name: 'Profile' }));
    expect(await screen.findByRole('link', { name: 'Orders' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Overview' }));
    expect(ordersAsked()).toBe(2);
  });

  it('stay for a shop that has sold', async () => {
    answer(application('approved'), { sold: 2 });
    render(
      <MemoryRouter initialEntries={['/seller']}>
        <SellerPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('link', { name: /See your orders/ })).toHaveAttribute('href', '/seller/orders');
    expect(screen.getByRole('link', { name: /See your earnings/ })).toHaveAttribute('href', '/seller/earnings');
  });
});

describe('the seller page a review notification opens', () => {
  const renderPage = () =>
    render(
      <MemoryRouter initialEntries={['/seller']}>
        <SellerPage />
      </MemoryRouter>,
    );

  it('leads an applicant who was asked for more to the reviewer’s words', async () => {
    answer(application('more_info_required'));
    renderPage();
    expect(await screen.findByText(/We need a little more/)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('link', { name: /See what our reviewer said/ }));
    expect(await screen.findByText('The GST certificate is blurred.')).toBeInTheDocument();
  });

  it('opens an approved seller’s shop, without orders while there are none', async () => {
    answer(application('approved'));
    renderPage();
    expect(await screen.findByRole('link', { name: /Open my shop/ })).toHaveAttribute('href', '/seller/materials');
    expect(screen.queryByRole('link', { name: /See your orders/ })).not.toBeInTheDocument();
  });
});
