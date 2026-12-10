import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { SellerOrder, SellerOrderPage } from '@buybuild/contracts/types';
import { SellerOrdersPage } from '../routes/SellerOrdersPage';
import { setSession } from '../../../shared/stores/session.store';
import * as client from '../seller.api';

const order = (over: Partial<SellerOrder> = {}): SellerOrder => ({
  orderCode: 'BNB-2026-000101',
  status: 'confirmed',
  paymentStatus: 'paid',
  placedAt: '2026-12-09T05:30:00.000Z',
  paidAt: '2026-12-09T05:31:00.000Z',
  dispatchedAt: null,
  deliveredAt: null,
  deliveryPincode: '580020',
  deliverySlot: 'morning',
  items: [
    {
      skuCode: 'CEM-1',
      name: 'OPC 53 Cement',
      unit: 'bag',
      quantity: 5,
      unitPricePaise: 40000,
      lineSubtotalPaise: 200000,
      lineGstPaise: 56000,
    },
  ],
  subtotalPaise: 200000,
  gstPaise: 56000,
  deliveryPaise: 25000,
  totalPaise: 281000,
  commissionPaise: 7025,
  sellerSharePaise: 273975,
  ...over,
});

const page = (items: SellerOrder[], over: Partial<SellerOrderPage> = {}): SellerOrderPage => ({
  items,
  total: items.length,
  page: 1,
  limit: 20,
  counts: { placed: 0, confirmed: items.length, dispatched: 0, delivered: 0, cancelled: 0 },
  ...over,
});

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.search}</p>;
}

function renderPage(url = '/seller/orders') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/seller/orders"
          element={
            <>
              <SellerOrdersPage />
              <Where />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("A seller's orders", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    setSession({ id: 'u1', name: 'Ravi', isOnboarded: true } as never, 'buyer');
  });

  test('shows a loading skeleton before the orders arrive', () => {
    vi.spyOn(client, 'fetchSellerOrders').mockReturnValue(new Promise(() => {}));

    renderPage();

    expect(screen.getByRole('status', { name: 'Loading your orders' })).toBeInTheDocument();
  });

  test('lists what to pack and what the seller keeps', async () => {
    vi.spyOn(client, 'fetchSellerOrders').mockResolvedValue(page([order()]));

    renderPage();

    const card = await screen.findByRole('article', { name: 'Order BNB-2026-000101' });
    expect(within(card).getByText('OPC 53 Cement')).toBeInTheDocument();
    expect(within(card).getByText('5 bag')).toBeInTheDocument();
    expect(within(card).getByText('To pack')).toBeInTheDocument();
    expect(within(card).getByTestId('seller-share')).toHaveTextContent('2,739.75');
  });

  test('says so when there are no orders yet', async () => {
    vi.spyOn(client, 'fetchSellerOrders').mockResolvedValue(page([]));

    renderPage();

    expect(await screen.findByText('No orders yet')).toBeInTheDocument();
  });

  test('shows the error the server gave', async () => {
    vi.spyOn(client, 'fetchSellerOrders').mockRejectedValue(
      new Error('Your seller application has not been approved yet.'),
    );

    renderPage();

    expect(await screen.findByTestId('seller-orders-error')).toHaveTextContent(
      'Your seller application has not been approved yet.',
    );
  });

  test('keeps the chosen status in the URL and asks the server for it', async () => {
    const fetchOrders = vi.spyOn(client, 'fetchSellerOrders').mockResolvedValue(
      page([order()], {
        counts: { placed: 0, confirmed: 1, dispatched: 0, delivered: 2, cancelled: 0 },
      }),
    );

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Delivered/ }));

    expect(screen.getByTestId('where')).toHaveTextContent('?status=delivered');
    await screen.findByRole('button', { name: /Delivered/, pressed: true });
    expect(fetchOrders).toHaveBeenLastCalledWith({ status: 'delivered', page: 1, limit: 20 });
  });

  test('reads the status and page from the URL on arrival', async () => {
    const fetchOrders = vi
      .spyOn(client, 'fetchSellerOrders')
      .mockResolvedValue(page([order()], { total: 45, page: 2 }));

    renderPage('/seller/orders?status=confirmed&page=2');

    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
    expect(fetchOrders).toHaveBeenCalledWith({ status: 'confirmed', page: 2, limit: 20 });
  });
});
