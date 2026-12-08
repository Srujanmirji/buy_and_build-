import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { Order, Sku } from '@buybuild/contracts/types';
import { CheckoutPage } from '../features/materials/routes/CheckoutPage';
import {
  confirmOrderPayment,
  fetchCatalogue,
  placeOrder,
  startOrderPayment,
} from '../shared/api/orders.api';
import { payWithRazorpay } from '../features/materials/razorpay-checkout';
import { addToCart, clearCart } from '../shared/stores/cart.store';

vi.mock('../shared/api/orders.api', async () => {
  const { pagedFrom } = await import('../test/catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return {
    fetchCatalogue,
    fetchCataloguePage: pagedFrom(fetchCatalogue),
    placeOrder: vi.fn(),
    startOrderPayment: vi.fn(),
    confirmOrderPayment: vi.fn(),
  };
});
vi.mock('../features/materials/razorpay-checkout', () => ({
  payWithRazorpay: vi.fn(),
  isDismissed: () => false,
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
const RAZORPAY_RESULT = {
  razorpayOrderId: 'order_A',
  razorpayPaymentId: 'pay_1',
  razorpaySignature: 'sig',
};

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

describe('checkout after Razorpay takes the money', () => {
  beforeEach(() => {
    clearCart();
    addToCart(CEMENT as never, 5);
    vi.mocked(fetchCatalogue).mockResolvedValue([CEMENT]);
    vi.mocked(placeOrder).mockResolvedValue(ORDER);
    vi.mocked(startOrderPayment).mockResolvedValue({} as never);
    vi.mocked(payWithRazorpay).mockResolvedValue(RAZORPAY_RESULT);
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
});
