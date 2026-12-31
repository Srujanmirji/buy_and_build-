import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { MaterialsPage } from '../routes/MaterialsPage';
import { CheckoutPage } from '../routes/CheckoutPage';

// These tests cover the cart and checkout, which are switched off while
// materials take enquiries (shared/lib/materials-ordering.ts). They run with
// ordering on, as it will be when delivery comes back.
vi.mock('../../../shared/lib/materials-ordering', () => ({ MATERIALS_ORDERING: true }));

vi.mock('../../../shared/api/orders.api', async () => {
  const { facetsFrom, pagedFrom } = await import('../../../test/catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return { fetchCatalogue, fetchCataloguePage: pagedFrom(fetchCatalogue),
    fetchCatalogueFacets: facetsFrom(fetchCatalogue), placeOrder: vi.fn(), quoteOrder: vi.fn(() => new Promise(() => {})) };
});

const BASE = {
  category: 'cement', categoryName: 'Cement', brand: 'ultratech', brandName: 'UltraTech', specification: '50kg',
  mrpPaise: null, gstRateBp: 2800, inStock: true, isQrVerified: false, ratingCount: 0,
};
const CEMENT = { ...BASE, id: 'u1', offerId: 'offer-cement', skuCode: 'mat-101', sellerId: 'seller-a',
  sellerName: 'Hubballi Traders', name: 'UltraTech Cement', pricePaise: 38000, unit: 'bag', minOrderQty: 1 };
const PAINT = { ...BASE, id: 'u2', offerId: 'offer-paint', skuCode: 'mat-202', sellerId: 'seller-b',
  sellerName: 'Asian Depot', name: 'Asian Paints 1L', pricePaise: 90000, unit: 'can', minOrderQty: 1 };

function seedTwoSellers() {
  const line = (sku: typeof CEMENT, quantity: number) => ({
    sku: { id: sku.skuCode, offerId: sku.offerId, sellerId: sku.sellerId, sellerName: sku.sellerName, name: sku.name,
           brand: sku.brandName, pricePaise: sku.pricePaise, unit: sku.unit, minOrderQty: 1 },
    quantity,
  });
  localStorage.setItem('buybuild_cart_v1', JSON.stringify([line(CEMENT, 2), line(PAINT, 1)]));
}

async function stubCatalogue() {
  const { fetchCatalogue } = await import('../../../shared/api/orders.api');
  vi.mocked(fetchCatalogue).mockResolvedValue([CEMENT, PAINT] as never);
}

describe('cart drawer', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('groups the cart by seller, each with its own delivery', async () => {
    await stubCatalogue();
    seedTwoSellers();
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={['/materials?view=all&layout=list']}><MaterialsPage /></MemoryRouter>);

    await user.click(await screen.findByRole('button', { name: /^Cart/i }));

    const groups = await screen.findAllByTestId('cart-seller-group');
    expect(groups).toHaveLength(2);
    expect(groups[0]).toHaveTextContent('Sold by Hubballi Traders');
    expect(groups[1]).toHaveTextContent('Sold by Asian Depot');
    for (const group of groups) {
      expect(group).toHaveTextContent(/Delivery added when you place the order/i);
    }
    // The subtotal is not called "payable": GST and delivery come later.
    expect(screen.queryByText(/Total Payable/i)).not.toBeInTheDocument();
  });

  it('gives plus, minus and close 44px to tap, and plus and minus still change the count', async () => {
    await stubCatalogue();
    seedTwoSellers();
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={['/materials?view=all&layout=list']}><MaterialsPage /></MemoryRouter>);

    await user.click(await screen.findByRole('button', { name: /^Cart/i }));

    const more = await screen.findByRole('button', { name: 'More UltraTech Cement' });
    const fewer = screen.getByRole('button', { name: 'Fewer UltraTech Cement' });
    for (const button of [more, fewer, screen.getByRole('button', { name: 'Close cart' })]) {
      expect(button).toHaveClass('h-11', 'w-11');
    }
    await user.click(more);
    expect(more.previousElementSibling).toHaveTextContent('3');
    await user.click(fewer);
    expect(more.previousElementSibling).toHaveTextContent('2');
  });

  it('never promises free delivery, and has no progress bar towards it', async () => {
    // Delivery is each seller's own rate for the pincode, decided by the
    // server. A "free above ₹1,999" promise here was not what anyone charged.
    await stubCatalogue();
    localStorage.setItem(
      'buybuild_cart_v1',
      JSON.stringify([
        {
          sku: { id: CEMENT.skuCode, offerId: CEMENT.offerId, sellerId: CEMENT.sellerId,
                 sellerName: CEMENT.sellerName, name: CEMENT.name, brand: CEMENT.brandName,
                 pricePaise: CEMENT.pricePaise, unit: CEMENT.unit, minOrderQty: 1 },
          quantity: 10, // ₹3,800, above the old line
        },
      ]),
    );
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={['/materials?view=all&layout=list']}><MaterialsPage /></MemoryRouter>);

    await user.click(await screen.findByRole('button', { name: /^Cart/i }));

    const [group] = await screen.findAllByTestId('cart-seller-group');
    expect(group).not.toHaveTextContent(/free delivery|for free|₹250/i);
    expect(within(group!).queryByRole('progressbar')).not.toBeInTheDocument();
    expect(group!.querySelector('[style*="width"]')).toBeNull();
  });

  it('the plus and minus buttons change the right line', async () => {
    await stubCatalogue();
    seedTwoSellers();
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={['/materials?view=all&layout=list']}><MaterialsPage /></MemoryRouter>);

    await user.click(await screen.findByRole('button', { name: /^Cart/i }));
    await user.click(await screen.findByRole('button', { name: 'More UltraTech Cement' }));

    const saved = JSON.parse(localStorage.getItem('buybuild_cart_v1') ?? '[]') as { sku: { offerId: string }; quantity: number }[];
    expect(saved.find((l) => l.sku.offerId === 'offer-cement')?.quantity).toBe(3);
    expect(saved.find((l) => l.sku.offerId === 'offer-paint')?.quantity).toBe(1);
  });

  it('marks the drawer\'s prices as before GST, beside shelf prices that include it', async () => {
    await stubCatalogue();
    seedTwoSellers();
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={['/materials?view=all&layout=list']}><MaterialsPage /></MemoryRouter>);

    // The shelf shows ranges, never an exact price.
    expect((await screen.findAllByTestId('product-row')).length).toBeGreaterThan(0);
    expect(screen.queryByText('₹486.40')).toBeNull();
    // The cart's total is before GST, and says so: 2 × ₹380 + ₹900.
    // Both places it shows: the cart button and the floating bar.
    expect(screen.getAllByText(/₹1,660 \+ GST/)).toHaveLength(2);

    await user.click(await screen.findByRole('button', { name: /^Cart/i }));
    await screen.findByText('Your Order');

    // Each line's unit price and its total. Unmarked, ₹380 here beside ₹486 on
    // the shelf would read as two prices for one bag.
    expect(screen.getByText('₹380 / bag + GST')).toBeInTheDocument();
    expect(screen.getByText('₹900 / can + GST')).toBeInTheDocument();
    expect(screen.getAllByText(/^₹[\d,]+ \+ GST$/).length).toBeGreaterThanOrEqual(2);
  });
});

describe('shelf prices', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('shows the range with GST, and no exact price, MRP or discount', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([
      // ₹300 + 18% is ₹354; the server's range round it. An MRP-based
      // discount would quote one seller's exact price, so none is shown.
      { ...CEMENT, pricePaise: 30000, gstRateBp: 1800, mrpPaise: 40000, priceRange: { lowPaise: 33000, highPaise: 38000 } },
    ] as never);
    render(<MemoryRouter initialEntries={['/materials?view=all&layout=list']}><MaterialsPage /></MemoryRouter>);

    expect(await screen.findByText('₹330 – ₹380')).toBeInTheDocument();
    expect(screen.getByText(/incl\. GST/)).toBeInTheDocument();
    expect(screen.queryByText('₹354')).toBeNull();
    expect(screen.queryByText('MRP ₹400')).toBeNull();
    expect(screen.queryByText(/% OFF/)).toBeNull();
  });
});

describe('checkout page layout', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('is in numbered steps: delivery, items, payment', async () => {
    await stubCatalogue();
    seedTwoSellers();
    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

    const headings = (await screen.findAllByRole('heading', { level: 2 })).map((h) => h.textContent);
    expect(headings.slice(0, 3)).toEqual(['1Delivery details', '2Review your items', '3Payment']);
  });

  it('only offers paying on delivery, and says the rest are coming', async () => {
    await stubCatalogue();
    seedTwoSellers();
    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

    const box = await screen.findByTestId('payment-methods');
    expect(within(box).getByRole('radio', { name: /Pay on delivery/i })).toBeChecked();
    for (const name of [/UPI/i, /Credit or debit card/i, /Net banking/i]) {
      expect(within(box).getByRole('radio', { name })).toBeDisabled();
    }
    expect(within(box).getAllByText(/Coming soon/i)).toHaveLength(3);
  });

  it('lists each seller\'s order in the summary', async () => {
    await stubCatalogue();
    seedTwoSellers();
    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

    const split = await screen.findByTestId('order-split');
    expect(split).toHaveTextContent(/2 orders, one per seller/);
    expect(split).toHaveTextContent('Hubballi Traders');
    expect(split).toHaveTextContent('Asian Depot');
  });
});
