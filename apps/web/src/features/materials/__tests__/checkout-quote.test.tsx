import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { OrderQuote, OrderQuoteRequest } from '@buybuild/contracts/types';
import { CheckoutPage } from '../routes/CheckoutPage';
import { ApiError } from '../../../shared/api/problem';

/**
 * D6: checkout shows the delivery the server will charge, quoted for each
 * seller's order from the same code that prices it.
 */
vi.mock('../../../shared/api/orders.api', async () => {
  const { facetsFrom, pagedFrom } = await import('../../../test/catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return {
    fetchCatalogue,
    fetchCataloguePage: pagedFrom(fetchCatalogue),
    fetchCatalogueFacets: facetsFrom(fetchCatalogue),
    placeOrder: vi.fn(),
    quoteOrder: vi.fn(),
  };
});

const CEMENT = {
  id: 'uuid-cement', offerId: 'offer-cement', skuCode: 'mat-101', sellerId: 'seller-a', sellerName: 'Hubballi Traders',
  name: 'UltraTech Cement', category: 'cement', categoryName: 'Cement & binders',
  brand: 'UltraTech', specification: '50kg', pricePaise: 38000, mrpPaise: 42000,
  unit: 'bag', gstRateBp: 2800, inStock: true, minOrderQty: 5,
};
const PAINT = {
  id: 'uuid-paint', offerId: 'offer-paint', skuCode: 'mat-202', sellerId: 'seller-b', sellerName: 'Asian Depot',
  name: 'Asian Paints Primer', category: 'paint', categoryName: 'Paint',
  brand: 'Asian Paints', specification: '20L', pricePaise: 90000, mrpPaise: 99000,
  unit: 'can', gstRateBp: 1800, inStock: true, minOrderQty: 1,
};

const cartLine = (sku: typeof CEMENT, quantity: number) => ({
  sku: { id: sku.skuCode, offerId: sku.offerId, sellerId: sku.sellerId, sellerName: sku.sellerName, name: sku.name,
         brand: sku.brand, pricePaise: sku.pricePaise, unit: sku.unit, minOrderQty: sku.minOrderQty },
  quantity,
});

function seed(...lines: ReturnType<typeof cartLine>[]) {
  localStorage.setItem('buybuild_cart_v1', JSON.stringify(lines));
}

/**
 * The browser prices this at ₹380 x 5 = ₹1,900 + ₹532 GST. The server says
 * ₹390 a bag, so every figure the page shows can be told apart from its own.
 */
const CEMENT_QUOTE: OrderQuote = {
  sellerName: 'Hubballi Traders', subtotalPaise: 195_000, gstPaise: 54_600, deliveryPaise: 15_000, totalPaise: 264_600,
};
/** ₹900 x 2 = ₹1,800 + 18% GST ₹324 = ₹2,124 before delivery. */
const PAINT_QUOTE: OrderQuote = {
  sellerName: 'Asian Depot', subtotalPaise: 180_000, gstPaise: 32_400, deliveryPaise: 0, totalPaise: 212_400,
};

async function api() {
  const module = await import('../../../shared/api/orders.api');
  return { fetchCatalogue: vi.mocked(module.fetchCatalogue), quoteOrder: vi.mocked(module.quoteOrder) };
}

/** Answers each seller's quote from its first item. */
const bySeller = (answers: Record<string, () => Promise<OrderQuote>>) => (request: OrderQuoteRequest) =>
  answers[request.items[0]!.offerId]!();

const groupOf = async (seller: string) =>
  (await screen.findAllByTestId('seller-group')).find((group) => group.textContent?.includes(seller))!;

const placeButton = () => screen.getByRole('button', { name: /^Place order$/i });

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe('delivery at checkout', () => {
  it('asks for nothing and keeps the old copy until there is a pincode', async () => {
    const { fetchCatalogue, quoteOrder } = await api();
    fetchCatalogue.mockResolvedValue([CEMENT] as never);
    seed(cartLine(CEMENT, 5));

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);

    expect(await screen.findByTestId('order-summary')).toHaveTextContent(/Added when you place the order/);
    expect(screen.getByText(/Total before delivery/)).toBeInTheDocument();
    expect(quoteOrder).not.toHaveBeenCalled();
  });

  it('shows the server’s delivery and a total that includes it, never "Free"', async () => {
    const user = userEvent.setup();
    const { fetchCatalogue, quoteOrder } = await api();
    fetchCatalogue.mockResolvedValue([CEMENT] as never);
    quoteOrder.mockResolvedValue(CEMENT_QUOTE);
    seed(cartLine(CEMENT, 5));

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
    await user.type(await screen.findByLabelText(/Pincode/i), '580030');

    expect(await within(await groupOf('Hubballi Traders')).findByText('Delivery ₹150')).toBeInTheDocument();
    expect(quoteOrder).toHaveBeenCalledWith({ items: [{ offerId: 'offer-cement', quantity: 5 }], deliveryPincode: '580030' });
    const summary = screen.getByTestId('order-summary');
    expect(summary).toHaveTextContent(/Delivery\s*₹150/);
    expect(summary).toHaveTextContent(/Subtotal\s*₹1,950/);
    expect(summary).toHaveTextContent(/GST\s*₹546/);
    expect(screen.getByTestId('order-total')).toHaveTextContent('2,646');
    expect(screen.queryByText(/Total before delivery/)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/free/i);
  });

  it('waits for all six digits of the pincode', async () => {
    const user = userEvent.setup();
    const { fetchCatalogue, quoteOrder } = await api();
    fetchCatalogue.mockResolvedValue([CEMENT] as never);
    quoteOrder.mockResolvedValue(CEMENT_QUOTE);
    seed(cartLine(CEMENT, 5));

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
    await user.type(await screen.findByLabelText(/Pincode/i), '58003');

    expect(within(await groupOf('Hubballi Traders')).getByText('Delivery added when you place the order')).toBeInTheDocument();
    expect(quoteOrder).not.toHaveBeenCalled();
  });

  it('going back to a pincode already quoted shows that answer without asking again', async () => {
    const user = userEvent.setup();
    const { fetchCatalogue, quoteOrder } = await api();
    fetchCatalogue.mockResolvedValue([CEMENT] as never);
    quoteOrder.mockImplementation(async (request) =>
      request.deliveryPincode === '580030' ? CEMENT_QUOTE : { ...CEMENT_QUOTE, deliveryPaise: 20_000, totalPaise: 269_600 },
    );
    seed(cartLine(CEMENT, 5));

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
    const pincode = await screen.findByLabelText(/Pincode/i);
    await user.type(pincode, '580030');
    const group = await groupOf('Hubballi Traders');
    await within(group).findByText('Delivery ₹150');
    await user.type(pincode, '{Backspace}1');
    await within(group).findByText('Delivery ₹200');
    await user.type(pincode, '{Backspace}0');

    expect(await within(group).findByText('Delivery ₹150')).toBeInTheDocument();
    expect(quoteOrder.mock.calls.filter(([request]) => request.deliveryPincode === '580030')).toHaveLength(1);
  });

  it('says while it works out delivery', async () => {
    const user = userEvent.setup();
    const { fetchCatalogue, quoteOrder } = await api();
    fetchCatalogue.mockResolvedValue([CEMENT] as never);
    quoteOrder.mockReturnValue(new Promise(() => {}));
    seed(cartLine(CEMENT, 5));

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
    await user.type(await screen.findByLabelText(/Pincode/i), '580030');

    expect(await within(await groupOf('Hubballi Traders')).findByText('Working out delivery…')).toBeInTheDocument();
  });

  it('adds up each seller’s quote, and a ₹0 delivery says ₹0', async () => {
    const user = userEvent.setup();
    const { fetchCatalogue, quoteOrder } = await api();
    fetchCatalogue.mockResolvedValue([CEMENT, PAINT] as never);
    quoteOrder.mockImplementation(
      bySeller({ 'offer-cement': async () => CEMENT_QUOTE, 'offer-paint': async () => PAINT_QUOTE }),
    );
    seed(cartLine(CEMENT, 5), cartLine(PAINT as never, 2));

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
    await user.type(await screen.findByLabelText(/Pincode/i), '580030');

    expect(await within(await groupOf('Asian Depot')).findByText('Delivery ₹0')).toBeInTheDocument();
    expect(within(await groupOf('Hubballi Traders')).getByText('Delivery ₹150')).toBeInTheDocument();
    // ₹2,646 + ₹2,124
    expect(screen.getByTestId('order-total')).toHaveTextContent('4,770');
    expect(screen.getByTestId('order-summary')).toHaveTextContent(/Delivery\s*₹150/);
    const split = screen.getByTestId('order-split');
    expect(split).toHaveTextContent('2 orders, one per seller');
    expect(split).not.toHaveTextContent(/before delivery/);
    expect(split).toHaveTextContent('2,646');
  });

  it('quotes again for a new pincode, and a slow answer for the old one is not shown', async () => {
    const user = userEvent.setup();
    const { fetchCatalogue, quoteOrder } = await api();
    fetchCatalogue.mockResolvedValue([CEMENT] as never);
    let answerOld: (quote: OrderQuote) => void = () => undefined;
    quoteOrder.mockImplementation((request) =>
      request.deliveryPincode === '580030'
        ? new Promise((resolve) => (answerOld = resolve))
        : Promise.resolve({ ...CEMENT_QUOTE, deliveryPaise: 20_000, totalPaise: 269_600 }),
    );
    seed(cartLine(CEMENT, 5));

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
    const pincode = await screen.findByLabelText(/Pincode/i);
    await user.type(pincode, '580030');
    await user.clear(pincode);
    await user.type(pincode, '580031');
    const group = await groupOf('Hubballi Traders');
    expect(await within(group).findByText('Delivery ₹200')).toBeInTheDocument();

    answerOld(CEMENT_QUOTE);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(within(group).getByText('Delivery ₹200')).toBeInTheDocument();
    expect(screen.getByTestId('order-total')).toHaveTextContent('2,696');
  });

  it('quotes again when a quantity changes', async () => {
    const user = userEvent.setup();
    const { fetchCatalogue, quoteOrder } = await api();
    fetchCatalogue.mockResolvedValue([CEMENT] as never);
    quoteOrder.mockResolvedValue(CEMENT_QUOTE);
    seed(cartLine(CEMENT, 5));

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
    await user.type(await screen.findByLabelText(/Pincode/i), '580030');
    await within(await groupOf('Hubballi Traders')).findByText('Delivery ₹150');

    const quantity = screen.getByLabelText('Quantity for UltraTech Cement');
    await user.tripleClick(quantity);
    await user.keyboard('6');

    await waitFor(() =>
      expect(quoteOrder).toHaveBeenLastCalledWith({ items: [{ offerId: 'offer-cement', quantity: 6 }], deliveryPincode: '580030' }),
    );
  });

  it('a refusal for one seller shows under that seller only, and stops the order', async () => {
    const user = userEvent.setup();
    const { fetchCatalogue, quoteOrder } = await api();
    fetchCatalogue.mockResolvedValue([CEMENT, PAINT] as never);
    quoteOrder.mockImplementation(
      bySeller({
        'offer-cement': async () => CEMENT_QUOTE,
        'offer-paint': async () => {
          throw new ApiError(409, 'Asian Depot does not deliver to 580030.');
        },
      }),
    );
    seed(cartLine(CEMENT, 5), cartLine(PAINT as never, 2));

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
    await user.type(await screen.findByLabelText(/Pincode/i), '580030');

    const paint = await groupOf('Asian Depot');
    expect(await within(paint).findByText(/Asian Depot does not deliver to 580030/)).toBeInTheDocument();
    expect(within(paint).getByText(/Remove these items or change the pincode/)).toBeInTheDocument();
    expect(within(await groupOf('Hubballi Traders')).queryByText(/does not deliver/)).not.toBeInTheDocument();
    expect(placeButton()).toBeDisabled();
    // Not every seller is quoted, so the summary keeps the old wording.
    expect(screen.getByText(/Total before delivery/)).toBeInTheDocument();
  });

  it('a lost connection keeps the order possible and says delivery comes before paying', async () => {
    const user = userEvent.setup();
    const { fetchCatalogue, quoteOrder } = await api();
    fetchCatalogue.mockResolvedValue([CEMENT] as never);
    quoteOrder.mockRejectedValue(new TypeError('Failed to fetch'));
    seed(cartLine(CEMENT, 5));

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
    await user.type(await screen.findByLabelText(/Pincode/i), '580030');

    expect(
      await within(await groupOf('Hubballi Traders')).findByText('Couldn’t work out delivery. It will be shown before you pay.'),
    ).toBeInTheDocument();
    expect(placeButton()).toBeEnabled();
  });

  it('a server error is treated like a lost connection, not a refusal', async () => {
    const user = userEvent.setup();
    const { fetchCatalogue, quoteOrder } = await api();
    fetchCatalogue.mockResolvedValue([CEMENT] as never);
    quoteOrder.mockRejectedValue(new ApiError(503, 'Service unavailable'));
    seed(cartLine(CEMENT, 5));

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
    await user.type(await screen.findByLabelText(/Pincode/i), '580030');

    expect(await within(await groupOf('Hubballi Traders')).findByText(/Couldn’t work out delivery/)).toBeInTheDocument();
    expect(placeButton()).toBeEnabled();
  });

  it('a signed-out visitor is asked to sign in, not shown an error', async () => {
    const user = userEvent.setup();
    const { fetchCatalogue, quoteOrder } = await api();
    fetchCatalogue.mockResolvedValue([CEMENT] as never);
    quoteOrder.mockRejectedValue(new ApiError(401, 'Sign in to continue'));
    seed(cartLine(CEMENT, 5));

    render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
    await user.type(await screen.findByLabelText(/Pincode/i), '580030');

    expect(await within(await groupOf('Hubballi Traders')).findByText('Sign in to see delivery')).toBeInTheDocument();
    expect(screen.queryByTestId('checkout-error')).not.toBeInTheDocument();
    expect(placeButton()).toBeEnabled();
  });
});
