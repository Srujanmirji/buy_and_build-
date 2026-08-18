import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OrderHistory } from '../features/account/components/OrderHistory';

vi.mock('../features/orders/orders.client', () => ({ fetchMyOrders: vi.fn() }));

const ORDER = {
  id: 'order-1',
  orderCode: 'BNB-2026-417150',
  status: 'placed' as const,
  items: [
    { skuId: 'u1', skuCode: 'mat-101', name: 'UltraTech Super Cement', unit: 'bag',
      unitPricePaise: 38000, gstRateBp: 2800, quantity: 5,
      lineSubtotalPaise: 190000, lineGstPaise: 53200 },
  ],
  deliveryName: 'Rajesh Kumar',
  deliveryPhone: '9845012345',
  deliveryPincode: '580030',
  deliveryAddress: 'Plot 42, Gokul Road, Hubballi',
  deliverySlot: 'Tomorrow 9am-12pm',
  subtotalPaise: 190000,
  gstPaise: 53200,
  deliveryPaise: 25000,
  totalPaise: 268200,
  placedAt: '2026-08-18T10:00:00.000Z',
};

describe('Order history', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists the orders the customer placed', async () => {
    const { fetchMyOrders } = await import('../features/orders/orders.client');
    vi.mocked(fetchMyOrders).mockResolvedValue([ORDER] as never);

    render(<OrderHistory />);

    expect(await screen.findByText('BNB-2026-417150')).toBeInTheDocument();
    expect(screen.getByText('₹2,682')).toBeInTheDocument();
  });

  it('shows the breakdown that was stored, not one recomputed today', async () => {
    // The failure this guards: joining to the live catalogue, so an old invoice
    // quietly changes when a price does.
    const user = userEvent.setup();
    const { fetchMyOrders } = await import('../features/orders/orders.client');
    vi.mocked(fetchMyOrders).mockResolvedValue([ORDER] as never);

    render(<OrderHistory />);
    await user.click(await screen.findByRole('button', { name: /View details/i }));

    expect(screen.getByText(/UltraTech Super Cement/)).toBeInTheDocument();
    // ₹1,900 is both the line total and the subtotal — one line, one product.
    expect(screen.getAllByText('₹1,900')).toHaveLength(2);
    expect(screen.getByText('₹532')).toBeInTheDocument();
    expect(screen.getByText('₹250')).toBeInTheDocument();
  });

  it('says there are none rather than showing an empty list', async () => {
    const { fetchMyOrders } = await import('../features/orders/orders.client');
    vi.mocked(fetchMyOrders).mockResolvedValue([] as never);

    render(<OrderHistory />);

    expect(await screen.findByTestId('orders-empty')).toBeInTheDocument();
  });

  it('reports a failure instead of implying you have never ordered', async () => {
    const { fetchMyOrders } = await import('../features/orders/orders.client');
    vi.mocked(fetchMyOrders).mockRejectedValue(new Error('Sign in to continue'));

    render(<OrderHistory />);

    expect(await screen.findByTestId('orders-error')).toHaveTextContent(/Sign in to continue/i);
    expect(screen.queryByTestId('orders-empty')).not.toBeInTheDocument();
  });
});
