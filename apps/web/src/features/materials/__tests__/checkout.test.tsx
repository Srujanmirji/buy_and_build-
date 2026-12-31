import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { CheckoutPage } from '../routes/CheckoutPage';

/**
 * Checkout had no test at all while it was a local mock. Now that it commits
 * someone to paying, these are the behaviours worth pinning: it must never send
 * a price, and it must never lose the basket on a failed request.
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
    fetchMyOrders: vi.fn(() => Promise.resolve([])),
  };
});

const CEMENT = {
  id: 'uuid-cement', offerId: 'offer-cement', skuCode: 'mat-101',
  name: 'UltraTech Cement', category: 'cement', categoryName: 'Cement & binders',
  brand: 'UltraTech', specification: '50kg', pricePaise: 38000, mrpPaise: 42000,
  unit: 'bag', gstRateBp: 2800, inStock: true, minOrderQty: 5,
};

function seedCart(pricePaise = 38000) {
  localStorage.setItem('buybuild_cart_v1', JSON.stringify([
    // The basket names the offer, not the product — several sellers list this
    // same cement, and the line has to say whose.
    { sku: { id: 'mat-101', offerId: 'offer-cement', name: 'UltraTech Cement', brand: 'UltraTech', pricePaise,
             unit: 'bag', minOrderQty: 5 }, quantity: 5 },
  ]));
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/Name on site/i), 'Rajesh Kumar');
  await user.type(screen.getByLabelText(/Mobile number/i), '9845012345');
  await user.type(screen.getByLabelText(/Pincode/i), '580030');
  await user.type(screen.getByLabelText(/Site address/i), 'Plot 42, Gokul Road, Hubballi');
  await user.click(await screen.findByRole('button', { name: /^Place order$/i }));
}

describe('Checkout', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  it('sends ids and quantities, never a price', async () => {
    // The failure this guards: a body that can carry a price is a body that can
    // name its own.
    const user = userEvent.setup();
    const { fetchCatalogue, placeOrder } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([CEMENT] as never);
    vi.mocked(placeOrder).mockResolvedValue({ orderCode: 'BNB-2026-000001' } as never);
    seedCart();

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
    await fillAndSubmit(user);

    await waitFor(() => expect(vi.mocked(placeOrder)).toHaveBeenCalled());
    const body = vi.mocked(placeOrder).mock.calls[0]?.[0];
    // The offer, not the product: a product no longer has one price.
    expect(body?.items).toEqual([{ offerId: 'offer-cement', quantity: 5 }]);
    expect(JSON.stringify(body)).not.toMatch(/price/i);
  });

  it('shows the reference the server returned, not one it invented', async () => {
    const user = userEvent.setup();
    const { fetchCatalogue, placeOrder } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([CEMENT] as never);
    vi.mocked(placeOrder).mockResolvedValue({ orderCode: 'BNB-2026-424242' } as never);
    seedCart();

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
    await fillAndSubmit(user);

    expect(await screen.findByText(/BNB-2026-424242/)).toBeInTheDocument();
  });

  it('keeps the basket when placing the order fails', async () => {
    // Clearing first would lose the cart and leave nothing to retry with.
    const user = userEvent.setup();
    const { fetchCatalogue, placeOrder } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([CEMENT] as never);
    vi.mocked(placeOrder).mockRejectedValue(new Error('Sign in to continue'));
    seedCart();

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
    await fillAndSubmit(user);

    expect(await screen.findByTestId('checkout-error')).toHaveTextContent(/Sign in to continue/i);
    expect(JSON.parse(localStorage.getItem('buybuild_cart_v1') ?? '[]')).toHaveLength(1);
    expect(screen.queryByTestId('order-confirmation')).not.toBeInTheDocument();
  });

  it('shows the price that will be billed when the cart has gone stale', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([CEMENT] as never);
    seedCart(30000); // the cart says ₹300; the catalogue says ₹380

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

    expect(await screen.findByTestId('checkout-warnings')).toHaveTextContent(/priced differently/i);
    // ₹380 x 5 = ₹1,900, +28% GST ₹532 = ₹2,432 — not the ₹1,500 subtotal the
    // stale cart would have produced. Delivery is not guessed into it.
    expect(await screen.findByTestId('order-total')).toHaveTextContent('2,432');
  });

  it('never promises free delivery or guesses a fee, even on a large basket', async () => {
    // The server charges each seller's own rate for the pincode, so a guessed
    // "Free" here could become ₹150 on the payment page.
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([{ ...CEMENT, pricePaise: 50000 }] as never);
    seedCart(50000); // ₹2,500, above the old ₹1,999 line

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

    const summary = await screen.findByTestId('order-summary');
    expect(summary).toHaveTextContent(/Delivery.*added when you place the order/i);
    await waitFor(() => expect(screen.getByTestId('order-total')).toHaveTextContent('3,200')); // ₹2,500 + ₹700 GST
    expect(screen.getByText(/Total before delivery/i)).toBeInTheDocument();
    const page = document.body.textContent ?? '';
    expect(page).not.toMatch(/free delivery|delivery free|for free/i);
    expect(page).not.toMatch(/₹250/);
  });

  it('will not submit while prices are still loading', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockReturnValue(new Promise(() => {})); // never resolves
    seedCart();

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

    expect(await screen.findByRole('button', { name: /Loading prices/i })).toBeDisabled();
    // Nothing is known about the prices yet, so nothing is said about them.
    expect(screen.queryByTestId('checkout-warnings')).not.toBeInTheDocument();
    expect(screen.getByTestId('order-summary')).not.toHaveTextContent('₹0');
  });

  it('says nothing about the items while prices load on a page the server drew', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockReturnValue(new Promise(() => {}));
    const page = <MemoryRouter><CheckoutPage /></MemoryRouter>;
    const container = document.createElement('div');
    container.innerHTML = renderToString(page); // the server cannot see the cart
    document.body.append(container);
    seedCart();

    render(page, { container, hydrate: true });

    expect(await screen.findByRole('button', { name: /Loading prices/i })).toBeDisabled();
    expect(screen.queryByTestId('checkout-warnings')).not.toBeInTheDocument();
  });

  it('does not call an item unavailable when its price could not be loaded', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockRejectedValue(new Error('Could not load current prices.'));
    seedCart();

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

    expect(await screen.findByText('Could not load current prices.')).toBeInTheDocument();
    expect(screen.queryByTestId('checkout-warnings')).not.toBeInTheDocument();
  });

  describe('a basket from several sellers', () => {
    const PAINT = {
      id: 'uuid-paint', offerId: 'offer-paint', skuCode: 'mat-202', sellerId: 'seller-b', sellerName: 'Asian Depot',
      name: 'Asian Paints Primer', category: 'paint', categoryName: 'Paint',
      brand: 'Asian Paints', specification: '20L', pricePaise: 90000, mrpPaise: 99000,
      unit: 'can', gstRateBp: 1800, inStock: true, minOrderQty: 1,
    };
    const STEEL = { ...CEMENT, sellerId: 'seller-a', sellerName: 'Hubballi Traders' };

    function seedTwoSellers() {
      localStorage.setItem('buybuild_cart_v1', JSON.stringify([
        { sku: { id: 'mat-101', offerId: 'offer-cement', sellerId: 'seller-a', sellerName: 'Hubballi Traders',
                 name: 'UltraTech Cement', brand: 'UltraTech', pricePaise: 38000, unit: 'bag', minOrderQty: 5 }, quantity: 5 },
        { sku: { id: 'mat-202', offerId: 'offer-paint', sellerId: 'seller-b', sellerName: 'Asian Depot',
                 name: 'Asian Paints Primer', brand: 'Asian Paints', pricePaise: 90000, unit: 'can', minOrderQty: 1 }, quantity: 2 },
      ]));
    }

    const savedQuantities = () =>
      Object.fromEntries(
        (JSON.parse(localStorage.getItem('buybuild_cart_v1') ?? '[]') as { sku: { offerId: string }; quantity: number }[])
          .map((l) => [l.sku.offerId, l.quantity]),
      );

    it('changes the quantity of the line it sits on', async () => {
      const user = userEvent.setup();
      const { fetchCatalogue } = await import('../../../shared/api/orders.api');
      vi.mocked(fetchCatalogue).mockResolvedValue([STEEL, PAINT] as never);
      seedTwoSellers();
      render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

      const paint = await screen.findByLabelText('Quantity for Asian Paints Primer');
      await user.tripleClick(paint);
      await user.keyboard('3');

      expect(savedQuantities()).toEqual({ 'offer-cement': 5, 'offer-paint': 3 });
    });

    it('keeps the line while its quantity box is cleared to type a new number', async () => {
      // Clearing the box read as a quantity of 0, which the cart treats as
      // remove: the line vanished mid-edit.
      const user = userEvent.setup();
      const { fetchCatalogue } = await import('../../../shared/api/orders.api');
      vi.mocked(fetchCatalogue).mockResolvedValue([STEEL, PAINT] as never);
      seedTwoSellers();
      render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

      const paint = await screen.findByLabelText('Quantity for Asian Paints Primer');
      await user.clear(paint);

      expect(savedQuantities()).toEqual({ 'offer-cement': 5, 'offer-paint': 2 });
      // And the new number replaces the old one. A box that snapped back to 2
      // when cleared turned a typed 12 into 212.
      expect(paint).toHaveValue(null);
      await user.type(paint, '12');
      expect(paint).toHaveValue(12);
      expect(savedQuantities()).toEqual({ 'offer-cement': 5, 'offer-paint': 12 });
    });

    it('leaving the box with a number it cannot order shows the line\'s quantity again', async () => {
      const user = userEvent.setup();
      const { fetchCatalogue } = await import('../../../shared/api/orders.api');
      vi.mocked(fetchCatalogue).mockResolvedValue([STEEL, PAINT] as never);
      seedTwoSellers();
      render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

      const paint = await screen.findByLabelText('Quantity for Asian Paints Primer');
      // One past the order API's 10,000 a line, typed: on the way it is 1, 10,
      // 100 and 1000, each a number the cart would take. None of them is what
      // the buyer asked for, so the quantity from before the edit comes back.
      await user.tripleClick(paint);
      await user.keyboard('10001');
      await user.tab();

      expect(paint).toHaveValue(2);
      expect(savedQuantities()).toEqual({ 'offer-cement': 5, 'offer-paint': 2 });

      // Likewise a box left empty.
      await user.clear(paint);
      await user.tab();
      expect(paint).toHaveValue(2);
      expect(savedQuantities()).toEqual({ 'offer-cement': 5, 'offer-paint': 2 });
    });

    it('shows a quantity changed elsewhere, such as in the cart drawer', async () => {
      const { fetchCatalogue } = await import('../../../shared/api/orders.api');
      const { setQuantity } = await import('../../../shared/stores/cart.store');
      vi.mocked(fetchCatalogue).mockResolvedValue([STEEL, PAINT] as never);
      seedTwoSellers();
      render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

      const paint = await screen.findByLabelText('Quantity for Asian Paints Primer');
      act(() => {
        setQuantity({ offerId: 'offer-paint' }, 7);
      });

      expect(paint).toHaveValue(7);
    });

    it('Remove takes out only the line it sits on', async () => {
      const user = userEvent.setup();
      const { fetchCatalogue } = await import('../../../shared/api/orders.api');
      vi.mocked(fetchCatalogue).mockResolvedValue([STEEL, PAINT] as never);
      seedTwoSellers();
      render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

      await user.click(await screen.findByRole('button', { name: 'Remove Asian Paints Primer' }));

      expect(savedQuantities()).toEqual({ 'offer-cement': 5 });
    });

    it('groups the items by seller and says they are delivered separately', async () => {
      const { fetchCatalogue } = await import('../../../shared/api/orders.api');
      vi.mocked(fetchCatalogue).mockResolvedValue([STEEL, PAINT] as never);
      seedTwoSellers();

      render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

      const groups = await screen.findAllByTestId('seller-group');
      expect(groups).toHaveLength(2);
      expect(groups[0]).toHaveTextContent('Sold by Hubballi Traders');
      expect(groups[1]).toHaveTextContent('Sold by Asian Depot');
      expect(screen.getByTestId('split-note')).toHaveTextContent(/2 sellers/);
    });

    it('places one order per seller, each with only its own items', async () => {
      const user = userEvent.setup();
      const { fetchCatalogue, placeOrder } = await import('../../../shared/api/orders.api');
      vi.mocked(fetchCatalogue).mockResolvedValue([STEEL, PAINT] as never);
      vi.mocked(placeOrder)
        .mockResolvedValueOnce({ orderCode: 'BNB-A' } as never)
        .mockResolvedValueOnce({ orderCode: 'BNB-B' } as never);
      seedTwoSellers();

      render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
      await fillAndSubmit(user);

      await waitFor(() => expect(vi.mocked(placeOrder)).toHaveBeenCalledTimes(2));
      expect(vi.mocked(placeOrder).mock.calls[0]?.[0].items).toEqual([{ offerId: 'offer-cement', quantity: 5 }]);
      expect(vi.mocked(placeOrder).mock.calls[1]?.[0].items).toEqual([{ offerId: 'offer-paint', quantity: 2 }]);
      expect(await screen.findByTestId('placed-orders')).toHaveTextContent(/BNB-A.*BNB-B/s);
    });

    it('keeps the seller whose order failed in the cart, and names the one that went through', async () => {
      const user = userEvent.setup();
      const { fetchCatalogue, placeOrder } = await import('../../../shared/api/orders.api');
      vi.mocked(fetchCatalogue).mockResolvedValue([STEEL, PAINT] as never);
      vi.mocked(placeOrder)
        .mockResolvedValueOnce({ orderCode: 'BNB-A' } as never)
        .mockRejectedValueOnce(new Error('Asian Depot is out of stock'));
      seedTwoSellers();

      render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
      await fillAndSubmit(user);

      // The order that went through is listed as placed; the error says who failed.
      expect(await screen.findByTestId('placed-so-far')).toHaveTextContent(/BNB-A/);
      expect(screen.getByTestId('checkout-error')).toHaveTextContent(/Asian Depot/);
      const left = JSON.parse(localStorage.getItem('buybuild_cart_v1') ?? '[]') as { sku: { offerId: string } }[];
      expect(left.map((line) => line.sku.offerId)).toEqual(['offer-paint']);
    });

    describe('when one seller fails partway', () => {
      const TILES = {
        ...PAINT, id: 'uuid-tiles', offerId: 'offer-tiles', skuCode: 'mat-303', sellerId: 'seller-c',
        sellerName: 'Dharwad Tiles', name: 'Kajaria Floor Tiles', brand: 'Kajaria',
      };

      function seedThreeSellers() {
        seedTwoSellers();
        const cart = JSON.parse(localStorage.getItem('buybuild_cart_v1') ?? '[]') as unknown[];
        cart.push({
          sku: { id: 'mat-303', offerId: 'offer-tiles', sellerId: 'seller-c', sellerName: 'Dharwad Tiles',
                 name: 'Kajaria Floor Tiles', brand: 'Kajaria', pricePaise: 90000, unit: 'can', minOrderQty: 1 },
          quantity: 1,
        });
        localStorage.setItem('buybuild_cart_v1', JSON.stringify(cart));
      }

      async function failOnSecond(user: ReturnType<typeof userEvent.setup>) {
        const { fetchCatalogue, placeOrder } = await import('../../../shared/api/orders.api');
        vi.mocked(fetchCatalogue).mockResolvedValue([STEEL, PAINT, TILES] as never);
        vi.mocked(placeOrder)
          .mockResolvedValueOnce({ orderCode: 'BNB-A' } as never)
          .mockRejectedValueOnce(new Error('Asian Depot is out of stock'));
        seedThreeSellers();
        render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
        await fillAndSubmit(user);
        return { placeOrder };
      }

      it('keeps what was placed on screen, links to paying it, and names who failed and who was not tried', async () => {
        const user = userEvent.setup();
        await failOnSecond(user);

        const placed = await screen.findByTestId('placed-so-far');
        expect(placed).toHaveTextContent(/BNB-A.*Hubballi Traders/s);
        expect(placed.querySelector('a[href="/account/orders"]')).not.toBeNull();
        const error = screen.getByTestId('checkout-error');
        expect(error).toHaveTextContent(/The order from Asian Depot couldn.t be placed: Asian Depot is out of stock/);
        expect(error).toHaveTextContent(/Dharwad Tiles wasn.t tried yet/);
        expect(screen.queryByTestId('order-confirmation')).not.toBeInTheDocument();
      });

      it('locks the delivery details once an order is placed', async () => {
        const user = userEvent.setup();
        await failOnSecond(user);

        await screen.findByTestId('placed-so-far');
        expect(screen.getByLabelText(/Name on site/i)).toHaveAttribute('readonly');
        expect(screen.getByLabelText(/Site address/i)).toHaveAttribute('readonly');
        expect(screen.getByLabelText(/Delivery slot/i)).toBeDisabled();
        expect(screen.getByText(/Used for the orders already placed/)).toBeInTheDocument();
      });

      it('a retry that succeeds confirms every order from the visit, not just the retried ones', async () => {
        const user = userEvent.setup();
        const { placeOrder } = await failOnSecond(user);
        await screen.findByTestId('placed-so-far');
        vi.mocked(placeOrder)
          .mockResolvedValueOnce({ orderCode: 'BNB-B' } as never)
          .mockResolvedValueOnce({ orderCode: 'BNB-C' } as never);

        await user.click(screen.getByRole('button', { name: /^Place order$/i }));

        expect(await screen.findByTestId('placed-orders')).toHaveTextContent(/BNB-A.*BNB-B.*BNB-C/s);
      });

      it('a retry that fails again still shows the orders placed before', async () => {
        const user = userEvent.setup();
        const { placeOrder } = await failOnSecond(user);
        await screen.findByTestId('placed-so-far');
        vi.mocked(placeOrder).mockRejectedValueOnce(new Error('Still out of stock'));

        await user.click(screen.getByRole('button', { name: /^Place order$/i }));

        await waitFor(() => expect(screen.getByTestId('checkout-error')).toHaveTextContent(/Still out of stock/));
        expect(screen.getByTestId('placed-so-far')).toHaveTextContent(/BNB-A/);
      });

      it('a seller whose request went unanswered is retried with the same key, so it can never be placed twice', async () => {
        const user = userEvent.setup();
        const { fetchCatalogue, placeOrder } = await import('../../../shared/api/orders.api');
        vi.mocked(fetchCatalogue).mockResolvedValue([STEEL, PAINT, TILES] as never);
        vi.mocked(placeOrder)
          .mockResolvedValueOnce({ orderCode: 'BNB-A' } as never)
          .mockRejectedValueOnce(new TypeError('Failed to fetch'))
          .mockRejectedValueOnce(new TypeError('Failed to fetch'));
        seedThreeSellers();
        render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
        await fillAndSubmit(user);
        await screen.findByTestId('placed-so-far');

        await user.click(screen.getByRole('button', { name: /^Place order$/i }));
        await waitFor(() => expect(vi.mocked(placeOrder)).toHaveBeenCalledTimes(3));

        expect(vi.mocked(placeOrder).mock.calls[2]?.[1]).toBe(vi.mocked(placeOrder).mock.calls[1]?.[1]);
      });

      it('a seller the server refused is sent with a fresh key next time: nothing was placed', async () => {
        const user = userEvent.setup();
        const { placeOrder } = await failOnSecond(user);
        await screen.findByTestId('placed-so-far');
        vi.mocked(placeOrder).mockRejectedValueOnce(new Error('Still out of stock'));

        await user.click(screen.getByRole('button', { name: /^Place order$/i }));
        await waitFor(() => expect(vi.mocked(placeOrder)).toHaveBeenCalledTimes(3));

        expect(vi.mocked(placeOrder).mock.calls[2]?.[1]).not.toBe(vi.mocked(placeOrder).mock.calls[1]?.[1]);
      });

      it('ordering a placed seller’s items again in the same visit is a new order, not the old one', async () => {
        const user = userEvent.setup();
        const { placeOrder } = await failOnSecond(user);
        await screen.findByTestId('placed-so-far');
        const { addToCart } = await import('../../../shared/stores/cart.store');
        act(() => {
          addToCart({ ...STEEL, id: 'mat-101' } as never, 5);
        });
        vi.mocked(placeOrder).mockResolvedValue({ orderCode: 'BNB-NEXT' } as never);

        await user.click(await screen.findByRole('button', { name: /^Place order$/i }));
        await waitFor(() => expect(vi.mocked(placeOrder).mock.calls.length).toBeGreaterThanOrEqual(3));

        const cementCalls = vi.mocked(placeOrder).mock.calls.filter(
          ([request]) => request.items[0]?.offerId === 'offer-cement',
        );
        expect(cementCalls).toHaveLength(2);
        expect(cementCalls[1]?.[1]).not.toBe(cementCalls[0]?.[1]);
      });

      it('the announced error names the orders that went through', async () => {
        const user = userEvent.setup();
        await failOnSecond(user);

        expect(await screen.findByTestId('checkout-error')).toHaveTextContent(/BNB-A \(Hubballi Traders\) is placed\./);
        expect(screen.getByRole('heading', { name: 'Placed so far' })).toBeInTheDocument();
      });

      it('locked fields point at the note that says why', async () => {
        const user = userEvent.setup();
        await failOnSecond(user);
        await screen.findByTestId('placed-so-far');

        const note = screen.getByText(/Used for the orders already placed/);
        expect(note.id).not.toBe('');
        for (const label of [/Name on site/i, /Mobile number/i, /Pincode/i, /Delivery slot/i, /Site address/i]) {
          expect(screen.getByLabelText(label).getAttribute('aria-describedby') ?? '').toContain(note.id);
        }
      });

      it('the delivery details can’t be changed while orders are being placed', async () => {
        const user = userEvent.setup();
        const { fetchCatalogue, placeOrder } = await import('../../../shared/api/orders.api');
        vi.mocked(fetchCatalogue).mockResolvedValue([STEEL, PAINT] as never);
        vi.mocked(placeOrder).mockReturnValue(new Promise(() => {}));
        seedTwoSellers();
        render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

        await fillAndSubmit(user);

        await waitFor(() => expect(screen.getByLabelText(/Site address/i)).toHaveAttribute('readonly'));
        expect(screen.getByLabelText(/Delivery slot/i)).toBeDisabled();
      });

      it('an emptied cart takes focus, so the change is read out', async () => {
        const user = userEvent.setup();
        await failOnSecond(user);
        await screen.findByTestId('placed-so-far');

        await user.click(screen.getByRole('button', { name: 'Remove Asian Paints Primer' }));
        await user.click(screen.getByRole('button', { name: 'Remove Kajaria Floor Tiles' }));

        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: /Placed: BNB-A/ })));
      });

      it('an emptied cart still shows what was placed, and where to pay for it', async () => {
        const user = userEvent.setup();
        await failOnSecond(user);
        await screen.findByTestId('placed-so-far');

        await user.click(screen.getByRole('button', { name: 'Remove Asian Paints Primer' }));
        await user.click(screen.getByRole('button', { name: 'Remove Kajaria Floor Tiles' }));

        const empty = await screen.findByTestId('checkout-placed-only');
        expect(empty).toHaveTextContent(/Placed: BNB-A\. Nothing else is left to check out\./);
        expect(screen.getByRole('link', { name: 'Pay for your orders' })).toHaveAttribute('href', '/account/orders');
        expect(screen.queryByText('Your cart is empty')).not.toBeInTheDocument();
      });
    });

    it('says each seller delivers separately, without guessing either fee', async () => {
      const { fetchCatalogue } = await import('../../../shared/api/orders.api');
      vi.mocked(fetchCatalogue).mockResolvedValue([STEEL, PAINT] as never);
      seedTwoSellers();

      render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

      const groups = await screen.findAllByTestId('seller-group');
      for (const group of groups) {
        expect(group).toHaveTextContent(/Delivery added when you place the order/i);
        expect(group).not.toHaveTextContent(/₹250|free/i);
      }
    });
  });
});
