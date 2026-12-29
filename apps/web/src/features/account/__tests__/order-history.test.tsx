import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { OrderHistory } from '../components/OrderHistory';

vi.mock('../../../shared/api/orders.api', () => ({ fetchMyOrders: vi.fn() }));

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
    const { fetchMyOrders } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchMyOrders).mockResolvedValue([ORDER] as never);

    render(<OrderHistory />);

    expect(await screen.findByText('BNB-2026-417150')).toBeInTheDocument();
    expect(screen.getByText('₹2,682')).toBeInTheDocument();
  });

  it('shows the breakdown that was stored, not one recomputed today', async () => {
    // The failure this guards: joining to the live catalogue, so an old invoice
    // quietly changes when a price does.
    const user = userEvent.setup();
    const { fetchMyOrders } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchMyOrders).mockResolvedValue([ORDER] as never);

    render(<OrderHistory />);
    await user.click(await screen.findByRole('button', { name: /View details/i }));

    expect(screen.getByText(/UltraTech Super Cement/)).toBeInTheDocument();
    // ₹1,900 is both the line total and the subtotal — one line, one product.
    expect(screen.getAllByText('₹1,900')).toHaveLength(2);
    expect(screen.getByText('₹532')).toBeInTheDocument();
    expect(screen.getByText('₹250')).toBeInTheDocument();
  });

  it('shows the delivery code on a dispatched order without opening it', async () => {
    // No order can be delivered without it: the driver asks for these digits.
    const { fetchMyOrders } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchMyOrders).mockResolvedValue([
      { ...ORDER, status: 'dispatched', deliveryCode: '482193' },
    ] as never);

    render(<OrderHistory />);

    // Seen once, in large type; heard digit by digit, never as one number.
    expect(await screen.findByText('482193')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('4 8 2 1 9 3')).toHaveClass('sr-only');
    expect(
      screen.getByText(
        "Read this to the driver when your materials arrive. Don't share it before then.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /View details/i })).toHaveAttribute('aria-expanded', 'false');
  });

  it.each(['placed', 'confirmed', 'delivered', 'cancelled'] as const)(
    'hides the delivery code on a %s order',
    async (status) => {
      // Before dispatch there is nothing to read out; after delivery the code is spent.
      const { fetchMyOrders } = await import('../../../shared/api/orders.api');
      vi.mocked(fetchMyOrders).mockResolvedValue([
        { ...ORDER, status, deliveryCode: '482193' },
      ] as never);

      render(<OrderHistory />);
      await screen.findByText('BNB-2026-417150');

      expect(screen.queryByText('482193')).not.toBeInTheDocument();
      expect(screen.queryByText(/Delivery code/)).not.toBeInTheDocument();
    },
  );

  it('a part-refunded order says how much went back, beside Paid, and in the breakdown', async () => {
    const user = userEvent.setup();
    const { fetchMyOrders } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchMyOrders).mockResolvedValue([
      { ...ORDER, status: 'confirmed', paymentStatus: 'paid', refundedPaise: 120000 },
    ] as never);
    render(<OrderHistory />);

    expect(await screen.findByText('Paid · ₹1,200 refunded')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /View details/i }));
    // The total is what was charged; what went back is its own row, in words.
    expect(screen.getAllByText('₹2,682').length).toBeGreaterThan(0);
    const row = screen.getByText('Refunded').closest('div');
    expect(row).toHaveTextContent('Refunded₹1,200');
  });

  it('a full refund still reads Refunded, and an order from an older server shows no refund', async () => {
    const { fetchMyOrders } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchMyOrders).mockResolvedValue([
      { ...ORDER, orderCode: 'BNB-FULL', status: 'cancelled', paymentStatus: 'refunded', refundedPaise: 268200 },
      { ...ORDER, orderCode: 'BNB-OLD', status: 'confirmed', paymentStatus: 'paid' },
    ] as never);
    render(<OrderHistory />);

    expect(await screen.findAllByText('Refunded')).not.toHaveLength(0);
    expect(screen.getByText('Paid')).toBeInTheDocument();
    expect(screen.queryByText(/refunded$/)).not.toBeInTheDocument();
  });

  it('says there are none rather than showing an empty list', async () => {
    const { fetchMyOrders } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchMyOrders).mockResolvedValue([] as never);

    // The empty list links onward, so it needs a router.
    render(
      <MemoryRouter>
        <OrderHistory />
      </MemoryRouter>,
    );

    expect(await screen.findByTestId('orders-empty')).toBeInTheDocument();
  });

  it('reports a failure instead of implying you have never ordered', async () => {
    const { fetchMyOrders } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchMyOrders).mockRejectedValue(new Error('Sign in to continue'));

    render(<OrderHistory />);

    expect(await screen.findByTestId('orders-error')).toHaveTextContent(/Sign in to continue/i);
    expect(screen.queryByTestId('orders-empty')).not.toBeInTheDocument();
  });
});
