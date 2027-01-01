import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Order } from '@buybuild/contracts/types';
import { OrderHistory } from '../components/OrderHistory';
import {
  cancelOrder,
  confirmOrderPayment,
  fetchMyOrders,
  startOrderPayment,
} from '../../../shared/api/orders.api';
import { payWithCashfree } from '../../../shared/lib/cashfree-checkout';
import { resetOrderingCache, setOrderingOpen } from '../../../shared/api/ordering.api';
import { ApiError } from '../../../shared/api/problem';

vi.mock('../../../shared/api/orders.api', () => ({
  cancelOrder: vi.fn(),
  confirmOrderPayment: vi.fn(),
  fetchMyOrders: vi.fn(),
  startOrderPayment: vi.fn(),
}));
// As on the live site, whatever this machine sets for development.
vi.mock('../../../shared/lib/materials-ordering', () => ({ MATERIALS_ORDERING: false }));
const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock('../../../shared/api/api-origin', async (original) => ({
  ...(await original<typeof import('../../../shared/api/api-origin')>()),
  apiFetch,
}));
// Only the popup is faked: confirming afterwards is the real shared code.
vi.mock('../../../shared/lib/cashfree-checkout', async (original) => ({
  ...(await original<typeof import('../../../shared/lib/cashfree-checkout')>()),
  payWithCashfree: vi.fn(),
}));

const order = (code: string, status: Order['status'], paymentStatus: Order['paymentStatus']) =>
  ({
    id: `id-${code}`,
    orderCode: code,
    status,
    paymentStatus,
    items: [],
    deliveryName: 'Asha',
    deliveryPhone: '9800000001',
    deliveryPincode: '580020',
    deliveryAddress: 'Dharwad',
    deliverySlot: 'Tomorrow',
    subtotalPaise: 200000,
    gstPaise: 56000,
    deliveryPaise: 0,
    totalPaise: 256000,
    placedAt: '2026-12-10T10:00:00.000Z',
  }) as unknown as Order;

const UNPAID = order('BB-UNPAID', 'placed', 'unpaid');
const INTENT = {
  amountPaise: 256000,
  isTestMode: true,
  orderCode: 'BB-UNPAID',
  paymentSessionId: 'session_1',
};

/** The card for one order. */
const card = (code: string) => screen.getByText(code).closest('li') as HTMLElement;

describe('Paying for or cancelling an unpaid order', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    apiFetch.mockRejectedValue(new TypeError('Failed to fetch'));
    resetOrderingCache();
  });

  it('offers Pay now and Cancel only on placed orders nobody has paid for', async () => {
    vi.mocked(fetchMyOrders).mockResolvedValue([
      UNPAID,
      order('BB-PENDING', 'placed', 'pending'),
      order('BB-PAID', 'confirmed', 'paid'),
      order('BB-CANCELLED', 'cancelled', 'unpaid'),
    ]);

    render(<OrderHistory />);
    await screen.findByText('BB-UNPAID');

    for (const code of ['BB-UNPAID', 'BB-PENDING']) {
      expect(within(card(code)).getByRole('button', { name: 'Pay now' })).toBeInTheDocument();
      expect(within(card(code)).getByRole('button', { name: 'Cancel order' })).toBeInTheDocument();
      expect(within(card(code)).getByText('Not paid')).toBeInTheDocument();
    }
    for (const code of ['BB-PAID', 'BB-CANCELLED']) {
      expect(within(card(code)).queryByRole('button', { name: 'Pay now' })).not.toBeInTheDocument();
      expect(
        within(card(code)).queryByRole('button', { name: 'Cancel order' }),
      ).not.toBeInTheDocument();
    }
    expect(within(card('BB-PAID')).getByText('Paid')).toBeInTheDocument();
  });

  it('pays, has the server confirm it, and shows the order paid', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchMyOrders)
      .mockResolvedValueOnce([UNPAID])
      .mockResolvedValue([order('BB-UNPAID', 'confirmed', 'paid')]);
    vi.mocked(startOrderPayment).mockResolvedValue(INTENT);
    vi.mocked(payWithCashfree).mockResolvedValue('finished');
    vi.mocked(confirmOrderPayment).mockResolvedValue(order('BB-UNPAID', 'confirmed', 'paid'));

    render(<OrderHistory />);
    await user.click(await screen.findByRole('button', { name: 'Pay now' }));

    expect(await within(card('BB-UNPAID')).findByText('Paid')).toBeInTheDocument();
    expect(startOrderPayment).toHaveBeenCalledWith('BB-UNPAID');
    expect(payWithCashfree).toHaveBeenCalledWith(INTENT);
    expect(confirmOrderPayment).toHaveBeenCalledWith({ orderCode: 'BB-UNPAID' });
    expect(screen.queryByRole('button', { name: 'Pay now' })).not.toBeInTheDocument();
  });

  it('an order already paid just refreshes, with no payment window and no error', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchMyOrders)
      .mockResolvedValueOnce([UNPAID])
      .mockResolvedValue([order('BB-UNPAID', 'confirmed', 'paid')]);
    vi.mocked(startOrderPayment).mockRejectedValue(
      new ApiError(409, 'This order has already been paid for'),
    );

    render(<OrderHistory />);
    await user.click(await screen.findByRole('button', { name: 'Pay now' }));

    expect(await within(card('BB-UNPAID')).findByText('Paid')).toBeInTheDocument();
    expect(payWithCashfree).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it("says why when the server won't open a payment", async () => {
    const user = userEvent.setup();
    vi.mocked(fetchMyOrders).mockResolvedValue([UNPAID]);
    vi.mocked(startOrderPayment).mockRejectedValue(
      new ApiError(409, 'Online payment is not switched on yet.'),
    );

    render(<OrderHistory />);
    await user.click(await screen.findByRole('button', { name: 'Pay now' }));

    expect(await within(card('BB-UNPAID')).findByRole('alert')).toHaveTextContent(
      'Online payment is not switched on yet.',
    );
    expect(within(card('BB-UNPAID')).getByRole('button', { name: 'Pay now' })).toBeEnabled();
  });

  it('switches Pay now off, and says why, while online ordering is closed', async () => {
    vi.mocked(fetchMyOrders).mockResolvedValue([UNPAID]);
    setOrderingOpen(false);
    render(<OrderHistory />);

    const payNow = await screen.findByRole('button', { name: 'Pay now' });
    expect(payNow).toBeDisabled();
    expect(payNow).toHaveAccessibleDescription(
      /can’t pay for this order while online ordering is closed/,
    );
    expect(screen.getByRole('button', { name: 'Cancel order' })).toBeEnabled();

    act(() => setOrderingOpen(true));
    expect(payNow).toBeEnabled();
  });

  it('follows ordering when it opens or closes, on opening the page and on coming back to the tab', async () => {
    vi.mocked(fetchMyOrders).mockResolvedValue([UNPAID]);
    setOrderingOpen(false);
    apiFetch.mockImplementation(async () => Response.json({ isOpen: true }));
    render(<OrderHistory />);
    const payNow = await screen.findByRole('button', { name: 'Pay now' });
    await vi.waitFor(() => expect(payNow).toBeEnabled());

    apiFetch.mockImplementation(async () => Response.json({ isOpen: false }));
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await vi.waitFor(() => expect(payNow).toBeDisabled());
  });

  it('switches every Pay now off once the server says ordering has closed', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchMyOrders).mockResolvedValue([UNPAID, order('BB-OTHER', 'placed', 'unpaid')]);
    vi.mocked(startOrderPayment).mockRejectedValue(
      new ApiError(503, 'Online ordering is closed at the moment.', 'ORDERING_CLOSED'),
    );
    setOrderingOpen(true);
    render(<OrderHistory />);
    await screen.findByText('BB-UNPAID');
    await user.click(within(card('BB-UNPAID')).getByRole('button', { name: 'Pay now' }));

    expect(await within(card('BB-UNPAID')).findByRole('alert')).toHaveTextContent(
      'Online ordering is closed at the moment.',
    );
    for (const code of ['BB-UNPAID', 'BB-OTHER'])
      expect(within(card(code)).getByRole('button', { name: 'Pay now' })).toBeDisabled();

    // Open again: the button works, and the old refusal is not left beside it.
    act(() => setOrderingOpen(true));
    expect(within(card('BB-UNPAID')).getByRole('button', { name: 'Pay now' })).toBeEnabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('a closed payment window that Cashfree confirms took nothing says so', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchMyOrders).mockResolvedValue([UNPAID]);
    vi.mocked(startOrderPayment).mockResolvedValue(INTENT);
    vi.mocked(payWithCashfree).mockResolvedValue('closed');
    vi.mocked(confirmOrderPayment).mockRejectedValue(new ApiError(402, 'No payment'));

    render(<OrderHistory />);
    await user.click(await screen.findByRole('button', { name: 'Pay now' }));

    expect(await within(card('BB-UNPAID')).findByRole('status')).toHaveTextContent(
      'No payment was taken.',
    );
    expect(within(card('BB-UNPAID')).getByText('Not paid')).toBeInTheDocument();
  });

  it('a payment that came after the order was cancelled says it will be refunded, and stops asking', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchMyOrders).mockResolvedValue([UNPAID]);
    vi.mocked(startOrderPayment).mockResolvedValue(INTENT);
    vi.mocked(payWithCashfree).mockResolvedValue('finished');
    vi.mocked(confirmOrderPayment).mockRejectedValue(
      new ApiError(
        409,
        "This payment arrived after the order was cancelled. We'll refund it — you don't need to do anything.",
        'PAYMENT_UNAPPLIED',
      ),
    );

    render(<OrderHistory />);
    await user.click(await screen.findByRole('button', { name: 'Pay now' }));

    expect(await within(card('BB-UNPAID')).findByRole('status')).toHaveTextContent(
      "This payment couldn't be applied to the order, so we'll refund it. You don't need to do anything.",
    );
    // A final answer: not asked again, as a payment still being confirmed would be.
    expect(confirmOrderPayment).toHaveBeenCalledTimes(1);
  });

  it("leaves a payment that went to Cashfree's own page for the webhook to record", async () => {
    const user = userEvent.setup();
    vi.mocked(fetchMyOrders).mockResolvedValue([UNPAID]);
    vi.mocked(startOrderPayment).mockResolvedValue(INTENT);
    vi.mocked(payWithCashfree).mockResolvedValue('redirected');

    render(<OrderHistory />);
    await user.click(await screen.findByRole('button', { name: 'Pay now' }));

    await vi.waitFor(() => expect(payWithCashfree).toHaveBeenCalled());
    // The browser is leaving: nothing is asked, and nothing is said.
    expect(confirmOrderPayment).not.toHaveBeenCalled();
    expect(within(card('BB-UNPAID')).queryByRole('status')).not.toBeInTheDocument();
  });

  it('says a confirmed payment went through, aloud, and keeps the keyboard in place', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchMyOrders)
      .mockResolvedValueOnce([UNPAID])
      .mockResolvedValue([order('BB-UNPAID', 'confirmed', 'paid')]);
    vi.mocked(startOrderPayment).mockResolvedValue(INTENT);
    vi.mocked(payWithCashfree).mockResolvedValue('finished');
    vi.mocked(confirmOrderPayment).mockResolvedValue(order('BB-UNPAID', 'confirmed', 'paid'));

    render(<OrderHistory />);
    await user.click(await screen.findByRole('button', { name: 'Pay now' }));

    expect(await screen.findByText('Order BB-UNPAID paid.')).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(within(card('BB-UNPAID')).getByRole('button', { name: /View details/ })).toHaveFocus(),
    );
  });

  it('a paid order whose list will not refresh says it was paid, not that something failed', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchMyOrders)
      .mockResolvedValueOnce([UNPAID])
      .mockRejectedValue(new Error('Failed to fetch'));
    vi.mocked(startOrderPayment).mockResolvedValue(INTENT);
    vi.mocked(payWithCashfree).mockResolvedValue('finished');
    vi.mocked(confirmOrderPayment).mockResolvedValue(order('BB-UNPAID', 'confirmed', 'paid'));

    render(<OrderHistory />);
    await user.click(await screen.findByRole('button', { name: 'Pay now' }));

    expect(await within(card('BB-UNPAID')).findByRole('status')).toHaveTextContent(
      'Payment received.',
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(within(card('BB-UNPAID')).getByRole('button', { name: 'Pay now' })).toBeDisabled();
  });

  it("keeps the server's reason when the list can't be fetched after a refused payment", async () => {
    const user = userEvent.setup();
    vi.mocked(fetchMyOrders)
      .mockResolvedValueOnce([UNPAID])
      .mockRejectedValue(new Error('Failed to fetch'));
    vi.mocked(startOrderPayment).mockRejectedValue(
      new ApiError(409, 'This order has already been paid for'),
    );

    render(<OrderHistory />);
    await user.click(await screen.findByRole('button', { name: 'Pay now' }));

    expect(await within(card('BB-UNPAID')).findByRole('alert')).toHaveTextContent(
      'This order has already been paid for',
    );
  });

  it('a cancel refused because the order was paid meanwhile shows it paid', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchMyOrders)
      .mockResolvedValueOnce([UNPAID])
      .mockResolvedValue([order('BB-UNPAID', 'confirmed', 'paid')]);
    vi.mocked(cancelOrder).mockRejectedValue(
      new ApiError(409, 'This order has already been paid for.'),
    );

    render(<OrderHistory />);
    await user.click(await screen.findByRole('button', { name: 'Cancel order' }));
    await user.click(screen.getByRole('button', { name: 'Yes, cancel order' }));

    expect(await within(card('BB-UNPAID')).findByText('Paid')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Order BB-UNPAID paid.')).toBeInTheDocument();
  });

  it('asks before cancelling, and keeping the order changes nothing', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchMyOrders).mockResolvedValue([UNPAID]);

    render(<OrderHistory />);
    await user.click(await screen.findByRole('button', { name: 'Cancel order' }));

    const dialog = screen.getByRole('dialog', { name: 'Cancel order BB-UNPAID?' });
    // The safe choice has focus, so a stray Enter keeps the order.
    expect(within(dialog).getByRole('button', { name: 'Keep order' })).toHaveFocus();
    expect(cancelOrder).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Keep order' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Back where the keyboard was, not dropped on the page.
    expect(within(card('BB-UNPAID')).getByRole('button', { name: 'Cancel order' })).toHaveFocus();
    expect(cancelOrder).not.toHaveBeenCalled();
    expect(within(card('BB-UNPAID')).getByText('Placed')).toBeInTheDocument();
  });

  it('cancels once confirmed, and the order shows cancelled', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchMyOrders).mockResolvedValue([UNPAID]);
    vi.mocked(cancelOrder).mockResolvedValue(order('BB-UNPAID', 'cancelled', 'unpaid'));

    render(<OrderHistory />);
    await user.click(await screen.findByRole('button', { name: 'Cancel order' }));
    await user.click(screen.getByRole('button', { name: 'Yes, cancel order' }));

    expect(await within(card('BB-UNPAID')).findByText('Cancelled')).toBeInTheDocument();
    expect(cancelOrder).toHaveBeenCalledWith('BB-UNPAID');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pay now' })).not.toBeInTheDocument();
  });

  it('a refused cancel says why and leaves the order as it was', async () => {
    const user = userEvent.setup();
    vi.mocked(fetchMyOrders).mockResolvedValue([UNPAID]);
    vi.mocked(cancelOrder).mockRejectedValue(
      new ApiError(409, 'A payment for this order is still being processed.'),
    );

    render(<OrderHistory />);
    await user.click(await screen.findByRole('button', { name: 'Cancel order' }));
    await user.click(screen.getByRole('button', { name: 'Yes, cancel order' }));

    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'A payment for this order is still being processed.',
    );
    expect(within(card('BB-UNPAID')).getByText('Placed')).toBeInTheDocument();
  });
});
