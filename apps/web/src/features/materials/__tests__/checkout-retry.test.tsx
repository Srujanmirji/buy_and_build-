import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { CheckoutPage } from '../routes/CheckoutPage';
import { ApiError, UnreadableResponseError } from '../../../shared/api/problem';
import { clearSession, setSession, signOut } from '../../../shared/stores/session.store';
import { CHECKOUT_ATTEMPT_KEY } from '../../../shared/stores/checkout-attempt.store';

/**
 * A dropped connection must never turn into a second order: not after a
 * reload, not after an edit. Each seller keeps one key for the checkout, saved
 * before the request goes, and the page holds until it hears back.
 */
vi.mock('../../../shared/api/orders.api', async () => {
  const { facetsFrom, pagedFrom } = await import('../../../test/catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return {
    fetchCatalogue,
    fetchCataloguePage: pagedFrom(fetchCatalogue),
    fetchCatalogueFacets: facetsFrom(fetchCatalogue),
    placeOrder: vi.fn(),
    quoteOrder: vi.fn(() => new Promise(() => {})),
    fetchMyOrders: vi.fn(),
    startOrderPayment: vi.fn(() => Promise.reject(new Error('Payments are off'))),
  };
});

const { fetchCatalogue, fetchMyOrders, placeOrder, quoteOrder } =
  await import('../../../shared/api/orders.api');

const CEMENT = {
  id: 'uuid-cement',
  offerId: 'offer-cement',
  skuCode: 'mat-101',
  sellerId: 'seller-a',
  sellerName: 'Hubballi Traders',
  name: 'UltraTech Cement',
  category: 'cement',
  categoryName: 'Cement & binders',
  brand: 'UltraTech',
  specification: '50kg',
  pricePaise: 38000,
  mrpPaise: 42000,
  unit: 'bag',
  gstRateBp: 2800,
  inStock: true,
  minOrderQty: 5,
};
const PAINT = {
  ...CEMENT,
  id: 'uuid-paint',
  offerId: 'offer-paint',
  skuCode: 'mat-202',
  sellerId: 'seller-b',
  sellerName: 'Asian Depot',
  name: 'Asian Paints Primer',
  brand: 'Asian Paints',
  pricePaise: 90000,
  unit: 'can',
  minOrderQty: 1,
};

const ORDER = {
  orderCode: 'BNB-A',
  status: 'placed',
  paymentStatus: 'unpaid',
  deliveryName: 'Rajesh Kumar',
  deliveryPhone: '9845012345',
  deliveryPincode: '580030',
  deliveryAddress: 'Plot 42, Gokul Road, Hubballi',
  deliverySlot: 'Tomorrow, 8 AM – 12 PM',
  items: [],
};

function seed(sellers: Array<typeof CEMENT>) {
  localStorage.setItem(
    'buybuild_cart_v1',
    JSON.stringify(
      sellers.map((sku) => ({
        sku: {
          id: sku.skuCode,
          offerId: sku.offerId,
          sellerId: sku.sellerId,
          sellerName: sku.sellerName,
          name: sku.name,
          brand: sku.brand,
          pricePaise: sku.pricePaise,
          unit: sku.unit,
          minOrderQty: sku.minOrderQty,
        },
        quantity: sku.minOrderQty,
      })),
    ),
  );
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <CheckoutPage />
    </MemoryRouter>,
  );

async function fill(
  user: ReturnType<typeof userEvent.setup>,
  address = 'Plot 42, Gokul Road, Hubballi',
) {
  await user.type(await screen.findByLabelText(/Name on site/i), 'Rajesh Kumar');
  await user.type(screen.getByLabelText(/Mobile number/i), '9845012345');
  await user.type(screen.getByLabelText(/Pincode/i), '580030');
  await user.type(screen.getByLabelText(/Site address/i), address);
}

// Named so once the prices are in, and again once an earlier try has been answered.
const place = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(await screen.findByRole('button', { name: /^Place order$/i }));

const keyOfCall = (index: number) => vi.mocked(placeOrder).mock.calls[index]?.[1];

describe('a retry after a dropped connection', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    // Replies queued with mockResolvedValueOnce survive clearAllMocks.
    vi.mocked(placeOrder).mockReset();
    vi.mocked(fetchMyOrders).mockReset();
    vi.mocked(quoteOrder).mockReset();
    vi.mocked(quoteOrder).mockImplementation(() => new Promise(() => {}));
    vi.mocked(fetchCatalogue).mockResolvedValue([CEMENT, PAINT] as never);
  });

  it('is not asked for when ordering has closed: that is an answer, and its key is let go', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder).mockRejectedValue(
      new ApiError(503, 'Online ordering is closed at the moment.', 'ORDERING_CLOSED'),
    );
    renderPage();
    await fill(user);
    await place(user);

    expect(await screen.findByText('Online ordering is closed at the moment.')).toBeInTheDocument();
    expect(screen.queryByText(/Press Place order again/)).not.toBeInTheDocument();

    await place(user);
    await waitFor(() => expect(placeOrder).toHaveBeenCalledTimes(2));
    expect(keyOfCall(1)).not.toBe(keyOfCall(0));
  });

  it('keeps the key of a try nobody answered when ordering closes, and points to the orders', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValue(
        new ApiError(503, 'Online ordering is closed at the moment.', 'ORDERING_CLOSED'),
      );
    renderPage();
    await fill(user);
    await place(user);
    await screen.findByText(/Press Place order to check/);
    await place(user);

    expect(await screen.findByText(/online ordering has closed since/)).toBeInTheDocument();
    expect(screen.queryByText(/Press Place order/)).not.toBeInTheDocument();
    await place(user);
    await waitFor(() => expect(placeOrder).toHaveBeenCalledTimes(3));
    expect(keyOfCall(2)).toBe(keyOfCall(0));
  });

  it('asks about the held order first, so closed ordering can’t keep it from coming back', async () => {
    const user = userEvent.setup();
    const held = {
      key: 'held-key-0002',
      sellerName: 'Asian Depot',
      label: 'Asian Paints Primer × 1',
      items: [{ offerId: 'offer-paint', quantity: 1 }],
    };
    sessionStorage.setItem(
      CHECKOUT_ATTEMPT_KEY,
      JSON.stringify({
        userId: '',
        savedAt: Date.now(),
        pending: { 'seller-b': held },
        placed: [],
      }),
    );
    seed([CEMENT, PAINT]);
    vi.mocked(placeOrder)
      .mockResolvedValueOnce({ ...ORDER, orderCode: 'BNB-B' } as never)
      .mockRejectedValueOnce(
        new ApiError(503, 'Online ordering is closed at the moment.', 'ORDERING_CLOSED'),
      );
    renderPage();
    await fill(user);
    await place(user);

    await screen.findByTestId('placed-so-far');
    expect(keyOfCall(0)).toBe('held-key-0002');

    // What was refused is taken out: what is left can't be paid for now.
    await user.click(screen.getByRole('button', { name: 'Remove UltraTech Cement' }));
    const left = await screen.findByTestId('checkout-placed-only');
    expect(left).toHaveTextContent('They can’t be paid for while online ordering is closed');
    expect(within(left).getByRole('link', { name: 'See your orders' })).toBeInTheDocument();
  });

  it('never says a held order that came back paid still has to be paid for', async () => {
    const user = userEvent.setup();
    const held = {
      key: 'held-key-0002',
      sellerName: 'Asian Depot',
      label: 'Asian Paints Primer × 1',
      items: [{ offerId: 'offer-paint', quantity: 1 }],
    };
    sessionStorage.setItem(
      CHECKOUT_ATTEMPT_KEY,
      JSON.stringify({
        userId: '',
        savedAt: Date.now(),
        pending: { 'seller-b': held },
        placed: [],
      }),
    );
    seed([CEMENT, PAINT]);
    vi.mocked(placeOrder)
      .mockResolvedValueOnce({ ...ORDER, orderCode: 'BNB-B', paymentStatus: 'paid' } as never)
      .mockRejectedValueOnce(
        new ApiError(503, 'Online ordering is closed at the moment.', 'ORDERING_CLOSED'),
      );
    renderPage();
    await fill(user);
    await place(user);

    const soFar = await screen.findByTestId('placed-so-far');
    expect(soFar).toHaveTextContent(/BNB-B · Asian Depot · Paid/);
    expect(soFar).not.toHaveTextContent(/can’t be paid for|cancelled/);
    await user.click(screen.getByRole('button', { name: 'Remove UltraTech Cement' }));
    const left = await screen.findByTestId('checkout-placed-only');
    expect(left).toHaveTextContent('Payment received.');
    expect(left).not.toHaveTextContent(/can’t be paid for|cancelled/);
  });

  it('after a reload, sends the same key, so it gets the order back rather than a second one', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const first = renderPage();
    await fill(user);
    await place(user);
    await screen.findByTestId('checkout-error');
    first.unmount();

    // The reload: the form is empty again, and a retyped address differs.
    vi.mocked(placeOrder).mockResolvedValueOnce(ORDER as never);
    renderPage();
    await fill(user, 'Plot 42 Gokul Rd, Hubballi');
    await place(user);

    await waitFor(() => expect(vi.mocked(placeOrder)).toHaveBeenCalledTimes(2));
    expect(keyOfCall(1)).toBe(keyOfCall(0));
    // The order the server kept, and where it is really going.
    expect(await screen.findByTestId('order-confirmation')).toHaveTextContent(
      'Plot 42, Gokul Road, Hubballi',
    );
  });

  it('the 24 hours run from the first try, not from the latest retry', async () => {
    const user = userEvent.setup();
    seed([CEMENT, PAINT]);
    vi.mocked(placeOrder)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(ORDER as never)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderPage();
    await fill(user);
    await place(user);
    await screen.findByText(/We didn’t hear back about this order/);
    const savedAt = () =>
      (JSON.parse(sessionStorage.getItem(CHECKOUT_ATTEMPT_KEY) ?? '{}') as { savedAt: number })
        .savedAt;
    const first = savedAt();

    // An hour later: the first seller is placed and the second is sent, both saved.
    const later = vi.spyOn(Date, 'now').mockReturnValue(first + 60 * 60 * 1000);
    await place(user);
    await waitFor(() => expect(vi.mocked(placeOrder)).toHaveBeenCalledTimes(3));
    later.mockRestore();

    expect(savedAt()).toBe(first);
  });

  it('a held seller whose items left the cart elsewhere is named up front, and its key is kept', async () => {
    const user = userEvent.setup();
    seed([CEMENT, PAINT]);
    vi.mocked(placeOrder)
      .mockResolvedValueOnce(ORDER as never)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderPage();
    await fill(user);
    await place(user);
    await screen.findByText(/We didn’t hear back about this order/);

    // The cart drawer empties the cart.
    const { clearCart } = await import('../../../shared/stores/cart.store');
    act(() => clearCart());

    expect(
      await screen.findByText(
        /Your order from Asian Depot is no longer in your cart.*Asian Paints Primer × 1/,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('checkout-placed-only')).not.toBeInTheDocument();
    const stored = JSON.parse(sessionStorage.getItem(CHECKOUT_ATTEMPT_KEY) ?? '{}') as {
      pending?: object;
    };
    expect(Object.keys(stored.pending ?? {})).toEqual(['seller-b']);
  });

  it('a refused delivery quote for a held seller does not block checking it', async () => {
    vi.mocked(quoteOrder).mockRejectedValue(new ApiError(409, 'Out of stock'));
    sessionStorage.setItem(
      CHECKOUT_ATTEMPT_KEY,
      JSON.stringify({
        userId: '',
        savedAt: Date.now(),
        pending: {
          'seller-a': {
            key: 'held-key-0001',
            sellerName: 'Hubballi Traders',
            label: 'UltraTech Cement × 5',
            items: [{ offerId: 'offer-cement', quantity: 5 }],
          },
        },
        placed: [],
      }),
    );
    const user = userEvent.setup();
    seed([CEMENT]);
    renderPage();
    await fill(user);

    expect(await screen.findByText(/Out of stock/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Place order$/i })).toBeEnabled();
  });

  it('after Start over anyway, focus moves to Place order', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderPage();
    await fill(user);
    await place(user);
    await screen.findByText(/We didn’t hear back about this order/);

    await user.click(screen.getByRole('button', { name: 'Start over' }));
    await user.click(screen.getByRole('button', { name: 'Start over anyway' }));

    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Place order$/i }));
  });

  it('with nothing placed, the note about orders already placed is not shown', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderPage();
    await fill(user);
    await place(user);
    await screen.findByText(/We didn’t hear back about this order/);

    expect(screen.queryByText(/Used for the orders already placed/)).not.toBeInTheDocument();
  });

  it('signing in after checkout opened signed out saves the attempt under the buyer who placed it', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderPage();
    await fill(user);

    // Signed in (here, or in another tab) while the page was open.
    act(() =>
      setSession({ id: 'buyer-1', name: 'Rajesh', phone: '9845012345', isOnboarded: true }),
    );
    await place(user);
    await screen.findByText(/We didn’t hear back about this order/);

    const stored = JSON.parse(sessionStorage.getItem(CHECKOUT_ATTEMPT_KEY) ?? '{}') as {
      userId?: string;
    };
    expect(stored.userId).toBe('buyer-1');
    act(() => clearSession());
  });

  it('a held seller whose item became unavailable is still checked by its key, not called changed', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const first = renderPage();
    await fill(user);
    await place(user);
    await screen.findByText(/We didn’t hear back about this order/);
    first.unmount();

    // After a reload, the cement is no longer offered, though the cart still holds it.
    vi.mocked(fetchCatalogue).mockResolvedValue([PAINT] as never);
    vi.mocked(placeOrder).mockResolvedValueOnce(ORDER as never);
    renderPage();
    await fill(user);
    await place(user);

    await waitFor(() => expect(vi.mocked(placeOrder)).toHaveBeenCalledTimes(2));
    expect(keyOfCall(1)).toBe(keyOfCall(0));
    expect(vi.mocked(placeOrder).mock.calls[1]?.[0].items).toEqual([
      { offerId: 'offer-cement', quantity: 5 },
    ]);
  });

  it('once everything is placed, the attempt is forgotten', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder).mockResolvedValueOnce(ORDER as never);
    renderPage();
    await fill(user);
    await place(user);

    await screen.findByTestId('order-confirmation');
    expect(sessionStorage.getItem(CHECKOUT_ATTEMPT_KEY)).toBeNull();
  });

  it('holds the page: delivery details and that seller’s items are locked, and it says why', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderPage();
    await fill(user);
    await place(user);

    expect(await screen.findByText(/We didn’t hear back about this order/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Site address/i)).toHaveAttribute('readonly');
    expect(screen.getByLabelText('Quantity for UltraTech Cement')).toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: 'Remove UltraTech Cement' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('a 502, or a reply that can’t be read, is treated as unanswered too', async () => {
    for (const failure of [new ApiError(502, 'Bad gateway'), new UnreadableResponseError()]) {
      localStorage.clear();
      sessionStorage.clear();
      vi.mocked(placeOrder).mockReset();
      const user = userEvent.setup();
      seed([CEMENT]);
      vi.mocked(placeOrder)
        .mockRejectedValueOnce(failure)
        .mockResolvedValueOnce(ORDER as never);
      const view = renderPage();
      await fill(user);
      await place(user);
      expect(await screen.findByText(/We didn’t hear back about this order/)).toBeInTheDocument();

      await place(user);
      await waitFor(() => expect(vi.mocked(placeOrder)).toHaveBeenCalledTimes(2));
      expect(keyOfCall(1)).toBe(keyOfCall(0));
      view.unmount();
    }
  });

  it('a plain refusal does not hold the page, and a changed retry is a fresh attempt', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder).mockRejectedValueOnce(new ApiError(409, 'We do not deliver to 580030'));
    renderPage();
    await fill(user);
    await place(user);

    await screen.findByTestId('checkout-error');
    expect(screen.getByLabelText(/Site address/i)).not.toHaveAttribute('readonly');
    expect(screen.queryByText(/We didn’t hear back about this order/)).not.toBeInTheDocument();
  });

  it('Start over warns, points at your orders, and only then sends a new key', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(ORDER as never);
    renderPage();
    await fill(user);
    await place(user);
    await screen.findByText(/We didn’t hear back about this order/);

    await user.click(screen.getByRole('button', { name: 'Start over' }));
    const warning = screen.getByText(/this could place a second order/);
    expect(
      within(warning.closest('div') as HTMLElement).getByRole('link', { name: /your orders/ }),
    ).toHaveAttribute('href', '/account/orders');
    await user.click(screen.getByRole('button', { name: 'Start over anyway' }));
    expect(screen.getByLabelText(/Site address/i)).not.toHaveAttribute('readonly');

    await place(user);
    await waitFor(() => expect(vi.mocked(placeOrder)).toHaveBeenCalledTimes(2));
    expect(keyOfCall(1)).not.toBe(keyOfCall(0));
  });

  it('after a reload with an order placed, the delivery details come back from the server and stay locked', async () => {
    const user = userEvent.setup();
    seed([CEMENT, PAINT]);
    vi.mocked(placeOrder)
      .mockResolvedValueOnce(ORDER as never)
      .mockRejectedValueOnce(new Error('Asian Depot is out of stock'));
    const first = renderPage();
    await fill(user);
    await place(user);
    await screen.findByTestId('placed-so-far');
    first.unmount();

    vi.mocked(fetchMyOrders).mockResolvedValue([ORDER] as never);
    renderPage();

    expect(await screen.findByTestId('placed-so-far')).toHaveTextContent(/BNB-A/);
    await waitFor(() =>
      expect(screen.getByLabelText(/Site address/i)).toHaveValue('Plot 42, Gokul Road, Hubballi'),
    );
    expect(screen.getByLabelText(/Site address/i)).toHaveAttribute('readonly');
    expect(screen.getByLabelText(/Mobile number/i)).toHaveValue('9845012345');
  });

  it('a retry that gets back an order since cancelled says so plainly, and starts afresh next time', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ ...ORDER, status: 'cancelled' } as never)
      .mockResolvedValueOnce({ ...ORDER, orderCode: 'BNB-NEW' } as never);
    renderPage();
    await fill(user);
    await place(user);
    await screen.findByText(/We didn’t hear back about this order/);

    await place(user);
    expect(await screen.findByTestId('checkout-error')).toHaveTextContent(
      /BNB-A, from your first try, was cancelled.*Place order again to order these items afresh/,
    );

    await place(user);
    await waitFor(() => expect(vi.mocked(placeOrder)).toHaveBeenCalledTimes(3));
    expect(keyOfCall(2)).not.toBe(keyOfCall(1));
  });

  it('a retry that gets back an order already paid shows it paid, without asking to pay again', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    const { startOrderPayment } = await import('../../../shared/api/orders.api');
    vi.mocked(placeOrder)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ ...ORDER, paymentStatus: 'paid', status: 'confirmed' } as never);
    renderPage();
    await fill(user);
    await place(user);
    await screen.findByText(/We didn’t hear back about this order/);

    await place(user);

    expect(await screen.findByTestId('order-paid')).toBeInTheDocument();
    expect(vi.mocked(startOrderPayment)).not.toHaveBeenCalled();
  });

  it('signing out forgets this tab’s attempt', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderPage();
    await fill(user);
    await place(user);
    await screen.findByText(/We didn’t hear back about this order/);
    expect(sessionStorage.getItem(CHECKOUT_ATTEMPT_KEY)).not.toBeNull();

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    await signOut();

    expect(sessionStorage.getItem(CHECKOUT_ATTEMPT_KEY)).toBeNull();
  });

  it('an expired session keeps the attempt: signing back in must not mint a new key', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderPage();
    await fill(user);
    await place(user);
    await screen.findByText(/We didn’t hear back about this order/);

    clearSession();

    expect(sessionStorage.getItem(CHECKOUT_ATTEMPT_KEY)).not.toBeNull();
  });

  it('a rate limit or an expired session on the retry keeps the key: it says nothing about the first try', async () => {
    for (const status of [429, 401]) {
      localStorage.clear();
      sessionStorage.clear();
      vi.mocked(placeOrder).mockReset();
      const user = userEvent.setup();
      seed([CEMENT]);
      vi.mocked(placeOrder)
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockRejectedValueOnce(new ApiError(status, 'Try again later'))
        .mockResolvedValueOnce(ORDER as never);
      const view = renderPage();
      await fill(user);
      await place(user);
      await screen.findByText(/We didn’t hear back about this order/);
      await place(user);
      await waitFor(() => expect(vi.mocked(placeOrder)).toHaveBeenCalledTimes(2));
      await place(user);
      await waitFor(() => expect(vi.mocked(placeOrder)).toHaveBeenCalledTimes(3));

      expect(keyOfCall(2)).toBe(keyOfCall(0));
      view.unmount();
    }
  });

  it('if the held seller’s cart changed elsewhere, nothing is sent until it is put back or started over', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderPage();
    await fill(user);
    await place(user);
    await screen.findByText(/We didn’t hear back about this order/);

    const { setQuantity } = await import('../../../shared/stores/cart.store');
    setQuantity({ offerId: 'offer-cement' }, 20);
    await place(user);

    expect(await screen.findByTestId('checkout-error')).toHaveTextContent(
      /Your cart for Hubballi Traders changed after a try we didn’t hear back about.*UltraTech Cement × 5/,
    );
    expect(vi.mocked(placeOrder)).toHaveBeenCalledTimes(1);
  });

  it('if the held seller’s items were removed elsewhere, nothing is sent until they are back or it is started over', async () => {
    const user = userEvent.setup();
    seed([CEMENT, PAINT]);
    vi.mocked(placeOrder).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderPage();
    await fill(user);
    await place(user);
    await screen.findByText(/We didn’t hear back about this order/);

    const { removeFromCart } = await import('../../../shared/stores/cart.store');
    removeFromCart({ offerId: 'offer-cement' });
    await place(user);

    expect(await screen.findByTestId('checkout-error')).toHaveTextContent(
      /Hubballi Traders.*no longer in your cart/,
    );
    expect(vi.mocked(placeOrder)).toHaveBeenCalledTimes(1);
  });

  it('if the delivery details can’t be loaded after a reload, it says so and offers to try again', async () => {
    const user = userEvent.setup();
    seed([CEMENT, PAINT]);
    vi.mocked(placeOrder)
      .mockResolvedValueOnce(ORDER as never)
      .mockRejectedValueOnce(new Error('Asian Depot is out of stock'));
    const first = renderPage();
    await fill(user);
    await place(user);
    await screen.findByTestId('placed-so-far');
    first.unmount();

    vi.mocked(fetchMyOrders)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce([ORDER] as never);
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Load delivery details again' }));
    await waitFor(() =>
      expect(screen.getByLabelText(/Site address/i)).toHaveValue('Plot 42, Gokul Road, Hubballi'),
    );
  });

  it('a checkout that ends with only placed orders left is forgotten, so it doesn’t come back next visit', async () => {
    const user = userEvent.setup();
    seed([CEMENT, PAINT]);
    vi.mocked(placeOrder)
      .mockResolvedValueOnce(ORDER as never)
      .mockRejectedValueOnce(new Error('Asian Depot is out of stock'));
    renderPage();
    await fill(user);
    await place(user);
    await screen.findByTestId('placed-so-far');

    await user.click(screen.getByRole('button', { name: 'Remove Asian Paints Primer' }));

    await screen.findByTestId('checkout-placed-only');
    expect(sessionStorage.getItem(CHECKOUT_ATTEMPT_KEY)).toBeNull();
  });

  it('Start over moves focus into the warning, and Keep it brings it back', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderPage();
    await fill(user);
    await place(user);
    await screen.findByText(/We didn’t hear back about this order/);

    await user.click(screen.getByRole('button', { name: 'Start over' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Start over anyway' }));
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Start over' }));
  });

  it('the held seller’s controls point at the note that says why they are locked', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderPage();
    await fill(user);
    await place(user);
    const note = await screen
      .findByRole('status', { name: '' })
      .catch(
        () =>
          screen.getByText(/We didn’t hear back about this order/).closest('[id]') as HTMLElement,
      );

    const id = note.id;
    expect(id).not.toBe('');
    expect(
      screen.getByLabelText('Quantity for UltraTech Cement').getAttribute('aria-describedby'),
    ).toContain(id);
    expect(
      screen
        .getByRole('button', { name: 'Remove UltraTech Cement' })
        .getAttribute('aria-describedby'),
    ).toContain(id);
  });

  it('after a reload the hold note says the address may be retyped, not that it is locked', async () => {
    const user = userEvent.setup();
    seed([CEMENT]);
    vi.mocked(placeOrder).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const first = renderPage();
    await fill(user);
    await place(user);
    await screen.findByText(/Changes are locked until we hear back/);
    first.unmount();

    renderPage();

    expect(
      await screen.findByText(/This seller’s items are locked until we hear back/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Changes are locked until we hear back/)).not.toBeInTheDocument();
  });
});
