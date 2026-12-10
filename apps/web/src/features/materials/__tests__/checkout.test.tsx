import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { CheckoutPage } from '../routes/CheckoutPage';

/**
 * Checkout had no test at all while it was a local mock. Now that it commits
 * someone to paying, these are the behaviours worth pinning: it must never send
 * a price, and it must never lose the basket on a failed request.
 */
vi.mock('../../../shared/api/orders.api', async () => {
  const { pagedFrom } = await import('../../../test/catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return {
    fetchCatalogue,
    fetchCataloguePage: pagedFrom(fetchCatalogue),
    placeOrder: vi.fn(),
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
    // ₹380 x 5 = ₹1,900, +28% GST ₹532, +₹250 delivery = ₹2,682 — not the
    // ₹1,500 subtotal the stale cart would have produced.
    expect(await screen.findByTestId('order-total')).toHaveTextContent('2,682');
  });

  it('will not submit while prices are still loading', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockReturnValue(new Promise(() => {})); // never resolves
    seedCart();

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

    expect(await screen.findByRole('button', { name: /Loading prices/i })).toBeDisabled();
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

      const error = await screen.findByTestId('checkout-error');
      expect(error).toHaveTextContent(/BNB-A/);
      expect(error).toHaveTextContent(/Asian Depot/);
      const left = JSON.parse(localStorage.getItem('buybuild_cart_v1') ?? '[]') as { sku: { offerId: string } }[];
      expect(left.map((line) => line.sku.offerId)).toEqual(['offer-paint']);
    });

    it('charges delivery per seller, not on the whole basket', async () => {
      const { fetchCatalogue } = await import('../../../shared/api/orders.api');
      vi.mocked(fetchCatalogue).mockResolvedValue([STEEL, PAINT] as never);
      seedTwoSellers();

      render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

      // Each seller's items are under the free-delivery line, so each pays it.
      const groups = await screen.findAllByTestId('seller-group');
      expect(groups[0]).toHaveTextContent(/Delivery ₹250/);
      expect(groups[1]).toHaveTextContent(/Delivery ₹250/);
    });
  });
});
