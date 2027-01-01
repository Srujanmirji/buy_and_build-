import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { Order, Sku } from '@buybuild/contracts/types';
import { CheckoutPage } from '../features/materials/routes/CheckoutPage';
import {
  confirmOrderPayment,
  fetchCatalogue,
  placeOrder,
  startOrderPayment,
} from '../shared/api/orders.api';
import { payWithCashfree } from '../shared/lib/cashfree-checkout';
import { ApiError } from '../shared/api/problem';
import { addToCart, clearCart } from '../shared/stores/cart.store';

vi.mock('../shared/api/orders.api', async () => {
  const { facetsFrom, pagedFrom } = await import('../test/catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return {
    fetchCatalogue,
    fetchCataloguePage: pagedFrom(fetchCatalogue),
    fetchCatalogueFacets: facetsFrom(fetchCatalogue),
    placeOrder: vi.fn(),
    quoteOrder: vi.fn(() => new Promise(() => {})),
    startOrderPayment: vi.fn(),
    confirmOrderPayment: vi.fn(),
  };
});
// Only the popup is faked: confirming afterwards is the real shared code.
vi.mock('../shared/lib/cashfree-checkout', async (original) => ({
  ...(await original<typeof import('../shared/lib/cashfree-checkout')>()),
  payWithCashfree: vi.fn(),
}));

const CEMENT: Sku = {
  id: '22222222-2222-4222-8222-222222222222',
  offerId: 'offer-cement',
  skuCode: 'mat-101',
  name: 'Structural cement',
  category: 'cement',
  categoryName: 'Cement',
  brand: 'local-cement',
  brandName: 'Local Cement',
  specification: '50kg bag',
  pricePaise: 38000,
  unit: 'bag',
  gstRateBp: 1800,
  inStock: true,
  minOrderQty: 5,
  isQrVerified: false,
  ratingCount: 0,
  imageUrl: null,
};
const ORDER = { orderCode: 'BNB-2026-123456', paymentStatus: 'unpaid' } as Order;

async function placeTheOrder() {
  render(
    <MemoryRouter>
      <CheckoutPage />
    </MemoryRouter>,
  );
  await screen.findByRole('button', { name: 'Place order' });
  fireEvent.change(screen.getByLabelText(/Name on site/), { target: { value: 'Asha' } });
  fireEvent.change(screen.getByLabelText(/Mobile number/), { target: { value: '9800000001' } });
  fireEvent.change(screen.getByLabelText(/Pincode/), { target: { value: '580020' } });
  fireEvent.change(screen.getByLabelText(/Site address/), {
    target: { value: '12 Station Road, Dharwad' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
}

describe('checkout after Cashfree takes the money', () => {
  beforeEach(() => {
    clearCart();
    addToCart(CEMENT as never, 5);
    vi.mocked(fetchCatalogue).mockResolvedValue([CEMENT]);
    vi.mocked(placeOrder).mockResolvedValue(ORDER);
    vi.mocked(startOrderPayment).mockResolvedValue({} as never);
    vi.mocked(payWithCashfree).mockResolvedValue('finished');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('never says no payment was taken when confirming keeps failing', async () => {
    vi.mocked(confirmOrderPayment).mockRejectedValue(new TypeError('Failed to fetch'));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await placeTheOrder();
    await screen.findByTestId('order-confirmation');
    // Past every retry delay (1 s + 3 s + 9 s).
    await act(() => vi.advanceTimersByTimeAsync(13_000));

    expect(await screen.findByTestId('order-payment-checking')).toHaveTextContent(
      /do not pay again/,
    );
    expect(screen.queryByTestId('order-unpaid')).toBeNull();
    // The first try and three retries.
    expect(confirmOrderPayment).toHaveBeenCalledTimes(4);
  });

  it('asks the server about the order, not about anything the browser says', async () => {
    vi.mocked(confirmOrderPayment).mockResolvedValue({ ...ORDER, paymentStatus: 'paid' });
    await placeTheOrder();

    expect(await screen.findByTestId('order-paid')).toBeInTheDocument();
    expect(confirmOrderPayment).toHaveBeenCalledWith({ orderCode: ORDER.orderCode });
  });

  it('keeps checking after a finished checkout even if Cashfree has no payment yet', async () => {
    // A UPI payment can still be settling when the popup says it finished.
    vi.mocked(confirmOrderPayment).mockRejectedValue(new ApiError(402, 'not verified'));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await placeTheOrder();
    await screen.findByTestId('order-confirmation');
    await act(() => vi.advanceTimersByTimeAsync(13_000));

    expect(await screen.findByTestId('order-payment-checking')).toBeInTheDocument();
    expect(screen.queryByTestId('order-unpaid')).toBeNull();
  });

  it('says nothing was taken when the popup was closed and Cashfree has no payment', async () => {
    vi.mocked(payWithCashfree).mockResolvedValue('closed');
    vi.mocked(confirmOrderPayment).mockRejectedValue(new ApiError(402, 'not verified'));
    await placeTheOrder();

    const unpaid = await screen.findByTestId('order-unpaid');
    expect(confirmOrderPayment).toHaveBeenCalledTimes(1);
    // Where the buyer can still pay for it, or cancel it.
    expect(within(unpaid).getByRole('link', { name: 'your orders' })).toHaveAttribute(
      'href',
      '/account/orders',
    );
  });

  it('says it cannot tell yet when the popup was closed and no check reached Cashfree', async () => {
    // A buyer can pay by UPI and close the popup; Cashfree being unreachable
    // proves nothing either way, so neither "unpaid" nor "it went through".
    vi.mocked(payWithCashfree).mockResolvedValue('closed');
    vi.mocked(confirmOrderPayment).mockRejectedValue(new ApiError(503, 'Cashfree unreachable'));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await placeTheOrder();
    await screen.findByTestId('order-confirmation');
    await act(() => vi.advanceTimersByTimeAsync(13_000));

    const unknown = await screen.findByTestId('order-payment-unknown');
    expect(unknown).toHaveTextContent(
      'We could not check your payment yet. If money left your account, this order will show as confirmed in your account and we will send you a notification — please do not pay again. If it did not, you can pay for it or cancel it from your orders. An order not paid within 3 days is cancelled.',
    );
    // Announced, since it arrives after the buyer has stopped looking.
    expect(unknown).toHaveAttribute('role', 'status');
    expect(screen.queryByTestId('order-unpaid')).toBeNull();
    expect(screen.queryByTestId('order-payment-checking')).toBeNull();
    // The first try and three retries.
    expect(confirmOrderPayment).toHaveBeenCalledTimes(4);
  });

  it('says it cannot tell yet when the popup was closed and the connection kept dropping', async () => {
    vi.mocked(payWithCashfree).mockResolvedValue('closed');
    vi.mocked(confirmOrderPayment).mockRejectedValue(new TypeError('Failed to fetch'));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await placeTheOrder();
    await screen.findByTestId('order-confirmation');
    await act(() => vi.advanceTimersByTimeAsync(13_000));

    expect(await screen.findByTestId('order-payment-unknown')).toBeInTheDocument();
    expect(screen.queryByTestId('order-unpaid')).toBeNull();
  });

  it('says nothing was taken once a retried check reaches Cashfree and it has no payment', async () => {
    vi.mocked(payWithCashfree).mockResolvedValue('closed');
    vi.mocked(confirmOrderPayment)
      .mockRejectedValueOnce(new ApiError(503, 'Cashfree unreachable'))
      .mockRejectedValue(new ApiError(402, 'not verified'));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await placeTheOrder();
    await screen.findByTestId('order-confirmation');
    await act(() => vi.advanceTimersByTimeAsync(13_000));

    expect(await screen.findByTestId('order-unpaid')).toBeInTheDocument();
    expect(screen.queryByTestId('order-payment-unknown')).toBeNull();
    expect(confirmOrderPayment).toHaveBeenCalledTimes(2);
  });

  it('does not offer to pay from the orders when ordering closed before the payment', async () => {
    vi.mocked(startOrderPayment).mockRejectedValue(
      new ApiError(503, 'Online ordering is closed at the moment.', 'ORDERING_CLOSED'),
    );
    await placeTheOrder();

    const closed = await screen.findByTestId('order-payment-closed');
    expect(closed).toHaveTextContent('you can’t pay for this order for now');
    expect(closed).toHaveTextContent('An order not paid within 3 days is cancelled.');
    expect(screen.queryByTestId('order-unpaid')).toBeNull();
  });

  it('names the order it cannot check when the basket was split between sellers', async () => {
    clearCart();
    const fromHubballi = { ...CEMENT, sellerId: 'seller-a', sellerName: 'Hubballi Traders' };
    const fromAsian = {
      ...CEMENT,
      id: '33333333-3333-4333-8333-333333333333',
      offerId: 'offer-paint',
      skuCode: 'mat-202',
      name: 'Primer',
      sellerId: 'seller-b',
      sellerName: 'Asian Depot',
    };
    addToCart(fromHubballi as never, 5);
    addToCart(fromAsian as never, 5);
    vi.mocked(fetchCatalogue).mockResolvedValue([fromHubballi, fromAsian]);
    vi.mocked(placeOrder)
      .mockResolvedValueOnce({ ...ORDER, orderCode: 'BNB-A' })
      .mockResolvedValueOnce({ ...ORDER, orderCode: 'BNB-B' });
    // The first seller's checkout finished and is paid; the second popup was closed.
    vi.mocked(payWithCashfree).mockResolvedValueOnce('finished').mockResolvedValueOnce('closed');
    vi.mocked(confirmOrderPayment).mockImplementation(async ({ orderCode }) => {
      if (orderCode === 'BNB-A') return { ...ORDER, orderCode, paymentStatus: 'paid' };
      throw new ApiError(503, 'Cashfree unreachable');
    });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await placeTheOrder();
    await screen.findByTestId('order-confirmation');
    await act(() => vi.advanceTimersByTimeAsync(13_000));

    expect(await screen.findByTestId('order-payment-unknown')).toHaveTextContent(
      /the order marked “Payment not confirmed yet” will show as confirmed/,
    );
    const placed = screen.getByTestId('placed-orders');
    expect(placed).toHaveTextContent('BNB-A · Hubballi Traders · Paid');
    expect(placed).toHaveTextContent('BNB-B · Asian Depot · Payment not confirmed yet');
  });

  it('sends the buyer to their orders for the part of a split basket left unpaid', async () => {
    clearCart();
    const fromHubballi = { ...CEMENT, sellerId: 'seller-a', sellerName: 'Hubballi Traders' };
    const fromAsian = {
      ...CEMENT,
      id: '33333333-3333-4333-8333-333333333333',
      offerId: 'offer-paint',
      skuCode: 'mat-202',
      name: 'Primer',
      sellerId: 'seller-b',
      sellerName: 'Asian Depot',
    };
    addToCart(fromHubballi as never, 5);
    addToCart(fromAsian as never, 5);
    vi.mocked(fetchCatalogue).mockResolvedValue([fromHubballi, fromAsian]);
    vi.mocked(placeOrder)
      .mockResolvedValueOnce({ ...ORDER, orderCode: 'BNB-A' })
      .mockResolvedValueOnce({ ...ORDER, orderCode: 'BNB-B' });
    // Paid for the first seller; closed the second popup, and Cashfree took nothing.
    vi.mocked(payWithCashfree).mockResolvedValueOnce('finished').mockResolvedValueOnce('closed');
    vi.mocked(confirmOrderPayment).mockImplementation(async ({ orderCode }) => {
      if (orderCode === 'BNB-A') return { ...ORDER, orderCode, paymentStatus: 'paid' };
      throw new ApiError(402, 'No payment');
    });
    await placeTheOrder();

    const partPaid = await screen.findByTestId('order-part-paid');
    // Nobody calls to collect: unpaid orders are cancelled after 3 days.
    expect(partPaid).toHaveTextContent('An order not paid within 3 days is cancelled.');
    expect(partPaid).not.toHaveTextContent(/call/i);
    expect(within(partPaid).getByRole('link', { name: 'your orders' })).toHaveAttribute(
      'href',
      '/account/orders',
    );
  });

  it('does not say nothing was taken while a UPI payment is still awaiting approval', async () => {
    vi.mocked(payWithCashfree).mockResolvedValue('closed');
    vi.mocked(confirmOrderPayment).mockRejectedValue(new ApiError(409, 'still being processed'));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await placeTheOrder();
    await screen.findByTestId('order-confirmation');
    await act(() => vi.advanceTimersByTimeAsync(13_000));

    expect(await screen.findByTestId('order-payment-unknown')).toBeInTheDocument();
    expect(screen.queryByTestId('order-unpaid')).toBeNull();
    expect(confirmOrderPayment).toHaveBeenCalledTimes(4);
  });

  it('shows paid when the buyer approves the UPI request while checkout is still checking', async () => {
    vi.mocked(payWithCashfree).mockResolvedValue('closed');
    vi.mocked(confirmOrderPayment)
      .mockRejectedValueOnce(new ApiError(409, 'still being processed'))
      .mockResolvedValue({ ...ORDER, paymentStatus: 'paid' });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await placeTheOrder();
    await screen.findByTestId('order-confirmation');
    await act(() => vi.advanceTimersByTimeAsync(13_000));

    expect(await screen.findByTestId('order-paid')).toBeInTheDocument();
  });

  it('shows paid when the popup was closed after a UPI payment went through', async () => {
    vi.mocked(payWithCashfree).mockResolvedValue('closed');
    vi.mocked(confirmOrderPayment).mockResolvedValue({ ...ORDER, paymentStatus: 'paid' });
    await placeTheOrder();

    expect(await screen.findByTestId('order-paid')).toBeInTheDocument();
  });

  it('shows paid once a retried confirmation goes through', async () => {
    vi.mocked(confirmOrderPayment)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue({ ...ORDER, paymentStatus: 'paid' });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await placeTheOrder();
    await screen.findByTestId('order-confirmation');
    // Past every retry delay (1 s + 3 s + 9 s).
    await act(() => vi.advanceTimersByTimeAsync(13_000));

    expect(await screen.findByTestId('order-paid')).toBeInTheDocument();
  });

  it('sends one key per checkout attempt, the same one when retried unchanged', async () => {
    vi.mocked(placeOrder)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue(ORDER);
    vi.mocked(confirmOrderPayment).mockResolvedValue({ ...ORDER, paymentStatus: 'paid' });
    await placeTheOrder();

    expect(await screen.findByText(/you will not get a second order/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
    await screen.findByTestId('order-confirmation');

    const [first, retry] = vi.mocked(placeOrder).mock.calls;
    expect(first?.[1]).toMatch(/^[0-9a-f-]{36}$/);
    expect(retry?.[1]).toBe(first?.[1]);
  });

  describe('earlier orders paid or cancelled from your orders before the retry', () => {
    const PAINT: Sku = {
      ...CEMENT,
      id: '33333333-3333-4333-8333-333333333333',
      offerId: 'offer-paint',
      name: 'Primer',
      minOrderQty: 1,
      sellerId: 'seller-b',
      sellerName: 'Asian Depot',
    } as Sku;
    const STEEL: Sku = { ...CEMENT, sellerId: 'seller-a', sellerName: 'Hubballi Traders' } as Sku;

    async function placeAThenRetryB(earlier: ApiError, later?: ApiError) {
      clearCart();
      addToCart(STEEL as never, 5);
      addToCart(PAINT as never, 1);
      vi.mocked(fetchCatalogue).mockResolvedValue([STEEL, PAINT]);
      vi.mocked(placeOrder)
        .mockResolvedValueOnce({ ...ORDER, orderCode: 'BNB-A' })
        .mockRejectedValueOnce(new Error('Asian Depot is out of stock'))
        .mockResolvedValueOnce({ ...ORDER, orderCode: 'BNB-B' });
      vi.mocked(startOrderPayment).mockImplementation(async (code: string) => {
        if (code === 'BNB-A') throw earlier;
        if (later) throw later;
        return {} as never;
      });
      vi.mocked(payWithCashfree).mockResolvedValue('closed');
      vi.mocked(confirmOrderPayment).mockRejectedValue(new ApiError(402, 'No payment'));

      await placeTheOrder();
      await screen.findByTestId('placed-so-far');
      fireEvent.click(screen.getByRole('button', { name: 'Place order' }));
      return screen.findByTestId('placed-orders');
    }

    it('one already paid shows as paid, not “no payment has been taken”', async () => {
      const list = await placeAThenRetryB(new ApiError(409, 'This order has already been paid for', 'ALREADY_PAID'));

      await vi.waitFor(() => expect(list).toHaveTextContent(/BNB-A.*Paid/s));
      expect(screen.queryByTestId('order-unpaid')).toBeNull();
    });

    it('one already paid shows as paid though ordering closed before the other could be', async () => {
      const list = await placeAThenRetryB(
        new ApiError(409, 'This order has already been paid for', 'ALREADY_PAID'),
        new ApiError(503, 'Online ordering is closed at the moment.', 'ORDERING_CLOSED'),
      );

      const closed = await screen.findByTestId('order-payment-closed');
      expect(closed).toHaveTextContent('Payment received for the orders marked paid.');
      expect(list).toHaveTextContent(/BNB-A.*Paid/s);
    });

    it('asks about every order when ordering has closed, so a paid one still says so', async () => {
      const list = await placeAThenRetryB(
        new ApiError(503, 'Online ordering is closed at the moment.', 'ORDERING_CLOSED'),
        new ApiError(409, 'This order has already been paid for', 'ALREADY_PAID'),
      );

      await vi.waitFor(() => expect(list).toHaveTextContent(/BNB-B.*Paid/s));
      expect(screen.getByTestId('order-payment-closed')).not.toHaveTextContent('No payment has been taken');
    });

    it('one cancelled is no longer listed as placed', async () => {
      await placeAThenRetryB(new ApiError(409, 'This order was cancelled', 'ORDER_CANCELLED'));

      // Only B is left, so it is confirmed as the one order, by its reference.
      await vi.waitFor(() =>
        expect(screen.getByTestId('order-confirmation')).not.toHaveTextContent(/BNB-A/),
      );
      expect(screen.getByTestId('order-confirmation')).toHaveTextContent(/BNB-B/);
    });
  });
});
