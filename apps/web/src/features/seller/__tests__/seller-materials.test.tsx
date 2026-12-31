import { describe, test, expect, vi, beforeEach, type MockInstance } from 'vitest';
import { act, render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, RouterProvider, createMemoryRouter } from 'react-router';
import { SellerMaterialsPage } from '../routes/SellerMaterialsPage';
import { setSession } from '../../../shared/stores/session.store';
import { EMPTY_SELLER_APPLICATION } from '../empty-application';
import * as client from '../seller.api';

const ordering = vi.hoisted(() => ({ on: true }));
vi.mock('../../../shared/lib/materials-ordering', () => ({
  get MATERIALS_ORDERING() {
    return ordering.on;
  },
}));

const CEMENT = {
  id: 'sku-cement',
  skuCode: 'mat-101',
  name: 'UltraTech Super Cement',
  category: 'cement' as const,
  categoryName: 'Cement & binders',
  brand: 'UltraTech',
  specification: '50kg bag',
  unit: 'bag',
  gstRateBp: 2800,
};

const CEMENT_NEW = { ...CEMENT, id: 'sku-new', name: 'Ramco Supergrade', brand: 'Ramco' };

const workspace = (over: Record<string, unknown> = {}) => ({
  id: 'seller-1',
  businessName: 'Dharwad Traders',
  status: 'active' as const,
  commissionBp: 250,
  deliveryFeePaise: null,
  freeAbovePaise: null,
  canSell: true,
  pincodes: ['580020'],
  offers: [],
  ...over,
});

/** A data router, as the site has: leaving with unsaved prices is held back by it. */
function renderPage(path = '/seller/materials') {
  const router = createMemoryRouter(
    [
      { path: '/seller/materials', element: <SellerMaterialsPage /> },
      { path: '*', element: <p>Another page</p> },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

/** One page of products, the way the server answers now. */
const productPage = (items: unknown[], over: Record<string, unknown> = {}) => ({
  items,
  total: items.length,
  page: 1,
  limit: 50,
  myOfferCount: 0,
  ...over,
});

describe("A seller's own shop", () => {
  beforeEach(() => {
    ordering.on = true;
    localStorage.clear();
    vi.restoreAllMocks();
    setSession({ id: 'u1', name: 'Ravi', isOnboarded: true } as never, 'buyer');
    vi.spyOn(client, 'fetchSellableProducts').mockResolvedValue(productPage([CEMENT]) as never);
  });

  test('says why nothing is on sale when no commission rate is set', async () => {
    // He can list goods nobody can buy. Without being told which of the two
    // is missing, that looks like a broken site rather than a pending setting.
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(
      workspace({ commissionBp: null, canSell: false }) as never,
    );

    renderPage();

    await waitFor(() =>
      expect(screen.getByTestId('seller-notice')).toHaveTextContent(/commission rate/i),
    );
  });

  test('says why nothing is on sale when he delivers nowhere', async () => {
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(
      workspace({ pincodes: [], canSell: false }) as never,
    );

    renderPage();

    await waitFor(() =>
      expect(screen.getByTestId('seller-notice')).toHaveTextContent(/where you deliver/i),
    );
  });

  test('names both when both are missing', async () => {
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(
      workspace({ commissionBp: null, pincodes: [], canSell: false }) as never,
    );

    renderPage();

    await waitFor(() => {
      const notice = screen.getByTestId('seller-notice');
      expect(notice).toHaveTextContent(/commission rate/i);
      expect(notice).toHaveTextContent(/where you deliver/i);
    });
  });

  test('a ready seller is told what we keep, not warned', async () => {
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(workspace() as never);

    renderPage();

    await waitFor(() => expect(screen.getByText(/We keep 2.5% of each sale/i)).toBeInTheDocument());
    expect(screen.queryByTestId('seller-notice')).not.toBeInTheDocument();
  });

  test('a suspended seller is told plainly', async () => {
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(
      workspace({ status: 'suspended' }) as never,
    );

    renderPage();

    await waitFor(() => expect(screen.getByTestId('seller-notice')).toHaveTextContent(/suspended/i));
  });

  test('a malformed pincode is refused before it reaches the server', async () => {
    const save = vi.spyOn(client, 'saveSellerPincodes').mockResolvedValue([]);
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(
      workspace({ pincodes: ['580020', '012345'] }) as never,
    );

    renderPage();

    await waitFor(() => expect(screen.getByRole('button', { name: /Save delivery areas/i })).toBeEnabled());
    screen.getByRole('button', { name: /Save delivery areas/i }).click();

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/012345 is not a pincode/i));
    expect(save).not.toHaveBeenCalled();
  });

  test('an unreachable account is an error, not an empty shop', async () => {
    vi.spyOn(client, 'fetchSellerWorkspace').mockRejectedValue(new Error('offline'));

    renderPage();

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/offline/i));
  });
});

describe('What a seller charges to deliver', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    setSession({ id: 'u1', name: 'Ravi', isOnboarded: true } as never, 'buyer');
    vi.spyOn(client, 'fetchSellableProducts').mockResolvedValue(productPage([CEMENT]) as never);
  });

  test('free is sent as nought, never as nothing', async () => {
    // Nothing means "use the platform's ₹250". A seller who promises free
    // delivery and is read as having said nothing bills his customers ₹250.
    const save = vi.spyOn(client, 'saveSellerDelivery').mockResolvedValue(undefined);
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(workspace() as never);

    renderPage();
    await waitFor(() => expect(screen.getByLabelText(/I deliver free/i)).toBeInTheDocument());

    fireEvent.click(screen.getByLabelText(/I deliver free/i));
    fireEvent.click(screen.getByRole('button', { name: /Save delivery charge/i }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({ deliveryFeePaise: 0, freeAbovePaise: null }),
    );
  });

  test("our rates are sent as nothing, never as nought", async () => {
    const save = vi.spyOn(client, 'saveSellerDelivery').mockResolvedValue(undefined);
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(
      workspace({ deliveryFeePaise: 0 }) as never,
    );

    renderPage();
    await waitFor(() => expect(screen.getByLabelText(/Use our standard/i)).toBeInTheDocument());

    fireEvent.click(screen.getByLabelText(/Use our standard/i));
    fireEvent.click(screen.getByRole('button', { name: /Save delivery charge/i }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({ deliveryFeePaise: null, freeAbovePaise: null }),
    );
  });

  test('his own charge goes in paise, with an optional threshold', async () => {
    const save = vi.spyOn(client, 'saveSellerDelivery').mockResolvedValue(undefined);
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(workspace() as never);

    renderPage();
    await waitFor(() => expect(screen.getByLabelText(/I charge my own/i)).toBeInTheDocument());

    fireEvent.click(screen.getByLabelText(/I charge my own/i));
    fireEvent.change(screen.getByLabelText(/Your delivery charge/i), { target: { value: '150' } });
    fireEvent.change(screen.getByLabelText(/Free delivery above/i), { target: { value: '3000' } });
    fireEvent.click(screen.getByRole('button', { name: /Save delivery charge/i }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({ deliveryFeePaise: 15_000, freeAbovePaise: 300_000 }),
    );
  });

  test('an existing free-delivery seller opens on the right choice', async () => {
    // Zero must not read as "unset" when the page loads either.
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(
      workspace({ deliveryFeePaise: 0 }) as never,
    );

    renderPage();

    await waitFor(() => expect(screen.getByLabelText(/I deliver free/i)).toBeChecked());
  });
});

describe('An applicant reading their own status', () => {
  beforeEach(() => vi.restoreAllMocks());

  test("shows the reviewer's own words, not an invented reason", async () => {
    // Everybody asked for more information used to be told the same thing —
    // that their GST certificate was blurry — whatever the reviewer had
    // actually written, sending people to fix a document that was never the
    // problem while the real note sat unread in the payload.
    const { StatusStep } = await import('../components/steps/StatusStep');

    render(
      <MemoryRouter>
        <StatusStep
          application={
            {
              ...EMPTY_SELLER_APPLICATION,
              status: 'more_info_required',
              referenceId: 'BNB-SELLER-2026-000001',
              reviewNotes: 'Your bank account name does not match your PAN.',
            }
          }
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/bank account name does not match/i)).toBeInTheDocument();
    expect(screen.queryByText(/blurry/i)).not.toBeInTheDocument();
  });

  test('an approved applicant is told so, and where to go next', async () => {
    // Previously this rendered an empty card: every branch compared against a
    // status the server does not send.
    const { StatusStep } = await import('../components/steps/StatusStep');

    render(
      <MemoryRouter>
        <StatusStep application={{ status: 'approved', referenceId: 'REF-1' } as never} />
      </MemoryRouter>,
    );

    expect(screen.getByText(/approved to sell/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /prices and delivery areas/i })).toBeInTheDocument();
  });

  test('no reference number is shown when there is none', async () => {
    // It used to invent BNB-SELLER-2026-8891, which somebody would quote to
    // support, who would not find it.
    const { StatusStep } = await import('../components/steps/StatusStep');

    render(
      <MemoryRouter>
        <StatusStep application={{ ...EMPTY_SELLER_APPLICATION, status: 'submitted' }} />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/BNB-SELLER-2026-8891/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Reference:/)).not.toBeInTheDocument();
  });
});

describe('My products', () => {
  const PRICED = { ...CEMENT, isMine: true, myOfferId: 'o1', myPricePaise: 39000, myInStock: true, myStockQty: 40, myDispatchDays: 1, myMinOrderQty: 5 };
  const WAITING = { ...CEMENT, id: 'sku-ppc', name: 'ACC PPC', brand: 'ACC', isMine: true, myPricePaise: null };
  const counts = { myOfferCount: 2, needPriceCount: 1, outOfStockCount: 0 };
  const at = renderPage;

  let fetchProducts: MockInstance<typeof client.fetchSellableProducts>;
  let saveMany: MockInstance<typeof client.saveSellerProducts>;
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    setSession({ id: 'u1', name: 'Ravi', isOnboarded: true } as never, 'buyer');
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(workspace() as never);
    fetchProducts = vi.spyOn(client, 'fetchSellableProducts').mockResolvedValue(productPage([PRICED, WAITING], counts) as never);
    saveMany = vi.spyOn(client, 'saveSellerProducts').mockResolvedValue(undefined);
  });

  test('lists only his own, with price, stock and what is still hidden', async () => {
    at('/seller/materials');
    const row = (await screen.findByText('UltraTech Super Cement')).closest('li') as HTMLElement;
    expect(row).toHaveTextContent('₹390 per bag without GST · 40 in stock · 1 day');
    expect(screen.getByText('ACC PPC').closest('li')).toHaveTextContent('No price yet, hidden from buyers');
    expect(fetchProducts).toHaveBeenCalledWith(expect.objectContaining({ mine: true }));
    for (const name of ['All 2', 'No price 1', 'Out of stock 0']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
  });

  test('the page in the address is the one opened', async () => {
    fetchProducts.mockResolvedValue(productPage([PRICED], { ...counts, total: 120 }) as never);
    renderPage('/seller/materials?products-page=2');

    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
    // Past the search box's pause: it must not send the list back to page 1.
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(fetchProducts).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
  });

  test('a search typed on a later page asks once, for page 1, and does not move the page', async () => {
    fetchProducts.mockResolvedValue(productPage([PRICED], { ...counts, total: 120 }) as never);
    const router = renderPage('/seller/materials?products-page=2');
    const box = await screen.findByLabelText('Search your products');
    fetchProducts.mockClear();

    fireEvent.change(box, { target: { value: 'cement' } });
    await waitFor(() => expect(router.state.location.search).toBe('?products-q=cement'));

    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument();
    await waitFor(() => expect(fetchProducts).toHaveBeenCalledTimes(1));
    expect(fetchProducts).toHaveBeenCalledWith(expect.objectContaining({ page: 1, q: 'cement' }));
    expect(router.state.preventScrollReset).toBe(true);
    // Page 2 of what was found can still be opened.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled());
    expect(fetchProducts).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
  });

  test('the search is in the address: opened from it, replaced while typing, beside what else is there', async () => {
    const router = renderPage('/seller/materials?from=mail&products=stock&products-q=acc');
    const box = await screen.findByLabelText('Search your products');
    expect(box).toHaveValue('acc');
    expect(fetchProducts.mock.calls).toEqual([[expect.objectContaining({ needs: 'stock', q: 'acc', page: 1 })]]);

    fetchProducts.mockClear();
    for (const value of ['u', 'ul', 'ultra']) fireEvent.change(box, { target: { value } });
    await waitFor(() => expect(router.state.location.search).toBe('?from=mail&products=stock&products-q=ultra'));
    expect(router.state.historyAction).toBe('REPLACE');
    await waitFor(() => expect(fetchProducts).toHaveBeenCalledTimes(1));
    expect(fetchProducts).toHaveBeenCalledWith(expect.objectContaining({ needs: 'stock', q: 'ultra' }));

    fireEvent.change(box, { target: { value: '' } });
    await waitFor(() => expect(router.state.location.search).toBe('?from=mail&products=stock'));
  });

  test('the search box follows the address when a link or the back button changes it', async () => {
    const router = renderPage('/seller/materials?products-q=acc');
    const box = await screen.findByLabelText('Search your products');

    await act(() => router.navigate('/seller/materials'));
    expect(box).toHaveValue('');
    // Past the box's pause: it must not put the old search back.
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(router.state.location.search).toBe('');

    await act(() => router.navigate(-1));
    expect(box).toHaveValue('acc');
    expect(fetchProducts).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'acc' }));
  });

  test('pressing the list already open keeps the search; another list starts without it', async () => {
    const router = renderPage('/seller/materials?products=stock&products-q=acc');
    const box = await screen.findByLabelText('Search your products');

    fireEvent.click(screen.getByRole('button', { name: 'Out of stock 0' }));
    expect(router.state.location.search).toBe('?products=stock&products-q=acc');
    expect(box).toHaveValue('acc');

    fireEvent.click(screen.getByRole('button', { name: 'All 2' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(await screen.findByLabelText('Search your products')).toHaveValue('');
  });

  test('a search opened from the address is not longer than the server takes', async () => {
    renderPage(`/seller/materials?products-q=${'a'.repeat(200)}`);
    await screen.findByLabelText('Search your products');
    expect(fetchProducts).toHaveBeenCalledWith(expect.objectContaining({ q: 'a'.repeat(120) }));
  });

  test('Next pressed the moment a search shows page 1 is not lost', async () => {
    fetchProducts.mockResolvedValue(productPage([PRICED], { ...counts, total: 120 }) as never);
    renderPage('/seller/materials?products-page=2');
    const box = await screen.findByLabelText('Search your products');
    await screen.findByText('Page 2 of 3');
    let isPressed = false;
    const press = new MutationObserver(() => {
      const next = screen.queryByRole<HTMLButtonElement>('button', { name: 'Next' });
      if (isPressed || !screen.queryByText('Page 1 of 3') || !next || next.disabled) return;
      isPressed = true;
      next.click();
    });
    press.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });

    fireEvent.change(box, { target: { value: 'cement' } });
    await waitFor(() => expect(isPressed).toBe(true));
    press.disconnect();

    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
  });

  test('a price is changed with what buyers will see, keeping the minimum order', async () => {
    const save = vi.spyOn(client, 'saveSellerOffer').mockResolvedValue(undefined);
    at('/seller/materials');
    fireEvent.click(await screen.findByRole('button', { name: 'Change UltraTech Super Cement' }));
    fireEvent.change(screen.getByLabelText('Your price for UltraTech Super Cement, without GST'), { target: { value: '400' } });
    expect(screen.getByTestId('gst-hint')).toHaveTextContent(/₹\s?512 with GST/);
    // Blank stock means he does not count, which is not none.
    fireEvent.change(screen.getByLabelText('Stock of UltraTech Super Cement'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({ skuId: CEMENT.id, pricePaise: 40000, stockQty: null, dispatchDays: 1, minOrderQty: 5 }),
    );
  });

  test('one tap marks it out of stock, keeping its price', async () => {
    at('/seller/materials');
    fireEvent.click(await screen.findByRole('switch', { name: 'UltraTech Super Cement in stock' }));
    await waitFor(() =>
      expect(saveMany).toHaveBeenCalledWith([{ skuId: CEMENT.id, pricePaise: 39000, stockQty: 0, dispatchDays: 1 }]),
    );
  });

  test('a dispatch time over 60 days is refused before it is sent', async () => {
    const save = vi.spyOn(client, 'saveSellerOffer').mockResolvedValue(undefined);
    at('/seller/materials');
    fireEvent.click(await screen.findByRole('button', { name: 'Change UltraTech Super Cement' }));
    fireEvent.change(screen.getByLabelText('Days to dispatch UltraTech Super Cement'), { target: { value: '90' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText(/0 to 60 days/)).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  test('those with no price are one list to fill in, and only the filled ones are sent', async () => {
    fetchProducts.mockResolvedValue(productPage([WAITING, { ...WAITING, id: 'sku-opc', name: 'ACC OPC' }], counts) as never);
    at('/seller/materials?products=price');
    fireEvent.change(await screen.findByLabelText('Your price for ACC PPC, per bag, without GST'), { target: { value: '360' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save 1 price' }));
    expect(fetchProducts).toHaveBeenCalledWith(expect.objectContaining({ needs: 'price' }));
    await waitFor(() =>
      expect(saveMany).toHaveBeenCalledWith([{ skuId: 'sku-ppc', pricePaise: 36000, stockQty: null, dispatchDays: null }]),
    );
  });

  test('more are ticked from every category, then wait for a price; his own are already ticked', async () => {
    vi.spyOn(client, 'fetchSellerShelves').mockResolvedValue([{ slug: 'cement', name: 'Cement', count: 2, subcategories: [] }]);
    at('/seller/materials');
    fireEvent.click(await screen.findByRole('button', { name: 'Select more products' }));
    fetchProducts.mockResolvedValue(productPage([PRICED, CEMENT_NEW]) as never);
    fireEvent.click(await screen.findByRole('button', { name: /^Cement/ }));

    const mine = await screen.findByRole('checkbox', { name: /UltraTech Super Cement.*In your shop/ });
    expect(mine).toBeChecked();
    expect(mine).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /Ramco Supergrade/ }));
    fetchProducts.mockResolvedValue(productPage([{ ...CEMENT_NEW, isMine: true }], counts) as never);
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 product' }));

    await waitFor(() =>
      expect(saveMany).toHaveBeenCalledWith([{ skuId: 'sku-new', pricePaise: null, stockQty: null, dispatchDays: null }]),
    );
    // Straight to its price.
    expect(await screen.findByLabelText('Your price for Ramco Supergrade, per bag, without GST')).toBeInTheDocument();
  });

  describe('prices typed and not saved yet', () => {
    const waiting = (id: string, name: string) => ({ ...WAITING, id, name });
    const priceOf = (name: string) => screen.findByLabelText(`Your price for ${name}, per bag, without GST`);
    const type = async (name: string, value: string) => fireEvent.change(await priceOf(name), { target: { value } });
    beforeEach(() => {
      fetchProducts.mockImplementation(async (query = {}) => {
        const item = query.page === 2 ? waiting('sku-two', 'Page Two') : waiting('sku-one', 'Page One');
        const items = query.needs === 'price' ? [item] : [PRICED];
        return productPage(items, { ...counts, page: query.page, total: 60 }) as never;
      });
    });

    test('stay when he turns the page, changes list or searches, and one press saves them all', async () => {
      at('/seller/materials?products=price');
      await type('Page One', '360');
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      await type('Page Two', '410');
      expect(screen.getByText(/1 typed on another page/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
      expect(await priceOf('Page One')).toHaveValue('360');

      fireEvent.click(screen.getByRole('button', { name: 'All 2' }));
      await screen.findByText('UltraTech Super Cement');
      fireEvent.click(screen.getByRole('button', { name: 'No price 1' }));
      expect(await priceOf('Page One')).toHaveValue('360');

      fireEvent.click(screen.getByRole('button', { name: 'Save 2 prices' }));
      await waitFor(() =>
        expect(saveMany).toHaveBeenCalledWith([
          { skuId: 'sku-one', pricePaise: 36000, stockQty: null, dispatchDays: null },
          { skuId: 'sku-two', pricePaise: 41000, stockQty: null, dispatchDays: null },
        ]),
      );
      await waitFor(() => expect(screen.getByRole('button', { name: 'Type a price to save' })).toBeDisabled());
    });

    test('a price rubbed out again is gone, not saved', async () => {
      at('/seller/materials?products=price');
      await type('Page One', '360');
      await type('Page One', '');
      expect(await priceOf('Page One')).toHaveValue('');
      expect(screen.getByRole('button', { name: 'Type a price to save' })).toBeDisabled();
    });

    test('stay when saving fails', async () => {
      saveMany.mockRejectedValue(new Error('offline'));
      at('/seller/materials?products=price');
      await type('Page One', '360');
      fireEvent.click(screen.getByRole('button', { name: 'Save 1 price' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('offline');
      expect(await priceOf('Page One')).toHaveValue('360');
    });

    test('are asked about before he leaves the page, and before the tab closes', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
      const closing = () => {
        const event = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
      };
      const router = at('/seller/materials?products=price');
      await priceOf('Page One');
      expect(closing()).toBe(false);
      await type('Page One', '360');
      expect(closing()).toBe(true);

      await act(() => router.navigate('/seller/enquiries'));
      expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/not saved what you typed for 1 product\./));
      expect(await priceOf('Page One')).toHaveValue('360');

      confirm.mockReturnValue(true);
      await act(() => router.navigate('/seller/enquiries'));
      expect(await screen.findByText('Another page')).toBeInTheDocument();
    });

    test('a change to a priced product also stays when he turns the page', async () => {
      at('/seller/materials');
      fireEvent.click(await screen.findByRole('button', { name: 'Change UltraTech Super Cement' }));
      fireEvent.change(screen.getByLabelText('Your price for UltraTech Super Cement, without GST'), { target: { value: '400' } });
      fireEvent.change(screen.getByLabelText('Minimum order for UltraTech Super Cement'), { target: { value: '8' } });
      fireEvent.click(screen.getByRole('button', { name: 'No price 1' }));
      await priceOf('Page One');
      fireEvent.click(screen.getByRole('button', { name: 'All 2' }));

      expect(await screen.findByLabelText('Your price for UltraTech Super Cement, without GST')).toHaveValue('400');
      expect(screen.getByLabelText('Minimum order for UltraTech Super Cement')).toHaveValue('8');
    });

    test('a minimum order put back to what is saved is not a change', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
      const router = at('/seller/materials');
      fireEvent.click(await screen.findByRole('button', { name: 'Change UltraTech Super Cement' }));
      const minimum = screen.getByLabelText('Minimum order for UltraTech Super Cement');
      fireEvent.change(minimum, { target: { value: '8' } });
      fireEvent.change(minimum, { target: { value: '5' } });
      expect(minimum).toHaveValue('5');

      await act(() => router.navigate('/seller/enquiries'));
      expect(confirm).not.toHaveBeenCalled();
      expect(screen.getByText('Another page')).toBeInTheDocument();
    });

    describe('with a minimum order typed in the other list', () => {
      let saveOne: MockInstance<typeof client.saveSellerOffer>;
      beforeEach(() => {
        saveOne = vi.spyOn(client, 'saveSellerOffer').mockResolvedValue(undefined);
        fetchProducts.mockResolvedValue(productPage([waiting('sku-one', 'Page One'), waiting('sku-two', 'Page Two')], counts) as never);
      });
      /** Page One priced with a minimum under All, then Page Two priced under No price. */
      const typeBoth = async (minimum: string) => {
        const router = at('/seller/materials');
        fireEvent.click(await screen.findByRole('button', { name: 'Change Page One' }));
        fireEvent.change(screen.getByLabelText('Your price for Page One, without GST'), { target: { value: '360' } });
        fireEvent.change(screen.getByLabelText('Minimum order for Page One'), { target: { value: minimum } });
        fireEvent.click(screen.getByRole('button', { name: 'No price 1' }));
        await type('Page Two', '410');
        fireEvent.click(screen.getByRole('button', { name: 'Save 2 prices' }));
        return router;
      };

      test('saves the minimum with its price, and then has nothing left to ask about', async () => {
        const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
        const router = await typeBoth('50');
        await waitFor(() =>
          expect(saveOne).toHaveBeenCalledWith({ skuId: 'sku-one', pricePaise: 36000, stockQty: null, dispatchDays: null, minOrderQty: 50 }),
        );
        expect(saveMany.mock.calls).toEqual([[[{ skuId: 'sku-two', pricePaise: 41000, stockQty: null, dispatchDays: null }]]]);
        await waitFor(() => expect(screen.getByRole('button', { name: 'Type a price to save' })).toBeDisabled());
        // The page may be left once closing the tab is no longer asked about either.
        await waitFor(() => expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true));
        await act(() => router.navigate('/seller/enquiries'));
        expect(confirm).not.toHaveBeenCalled();
      });

      test.each(['', '0'])('refuses a minimum of "%s" before anything is sent, and says where to change it', async (minimum) => {
        await typeBoth(minimum);
        expect(await screen.findByRole('alert')).toHaveTextContent(
          'The minimum order for Page One is at least one. Change it in the All list.',
        );
        expect(saveOne).not.toHaveBeenCalled();
        expect(saveMany).not.toHaveBeenCalled();
      });

      test('keeps only what was not saved when it fails part way', async () => {
        saveOne.mockRejectedValue(new Error('offline'));
        await typeBoth('50');
        expect(await screen.findByRole('alert')).toHaveTextContent('offline');
        expect(await priceOf('Page One')).toHaveValue('360');
        // Saved, so it is not left on the list looking as if its price was lost.
        expect(screen.queryByText('Page Two')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Save 1 price' })).toBeEnabled();
      });
    });
  });

  test('a product can leave the shop', async () => {
    const remove = vi.spyOn(client, 'removeSellerProducts').mockResolvedValue(undefined);
    at('/seller/materials');
    fireEvent.click(await screen.findByRole('button', { name: 'Change UltraTech Super Cement' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove from my shop' }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith([CEMENT.id]));
  });

  test('an empty shop says what to do; a list that fails to load can be tried again', async () => {
    fetchProducts.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(productPage([]) as never);
    at('/seller/materials');
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('seller-products-empty')).toHaveTextContent('Tick the products you sell');
  });
});

describe('A seller while ordering is off', () => {
  beforeEach(() => {
    ordering.on = false;
    localStorage.clear();
    vi.restoreAllMocks();
    setSession({ id: 'u1', name: 'Ravi', isOnboarded: true } as never, 'buyer');
    vi.spyOn(client, 'fetchSellableProducts').mockResolvedValue(productPage([CEMENT]) as never);
  });

  test('sees nothing about orders, commission or delivery charges', async () => {
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(
      workspace({ commissionBp: null, pincodes: ['580020'] }) as never,
    );
    renderPage();
    await screen.findByRole('link', { name: /enquiries/i });
    expect(screen.queryByText(/We keep|Your orders|commission rate|on sale yet|delivery charge/i)).toBeNull();
    expect(screen.queryByTestId('seller-notice')).toBeNull();
  });

  test('with no delivery pincodes is still told buyers cannot see the prices', async () => {
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(
      workspace({ commissionBp: null, pincodes: [] }) as never,
    );
    renderPage();
    const notice = await screen.findByTestId('seller-notice');
    expect(notice).toHaveTextContent(/buyers can't see your prices until you add the pincodes you deliver to/i);
    expect(notice).not.toHaveTextContent(/commission/i);
  });

  test('an approved applicant is not told prices are live, and is told where enquiries are', async () => {
    const { StatusStep } = await import('../components/steps/StatusStep');
    render(
      <MemoryRouter>
        <StatusStep application={{ status: 'approved', referenceId: 'REF-1' } as never} />
      </MemoryRouter>,
    );
    expect(screen.queryByText(/already live/i)).toBeNull();
    expect(screen.getByText(/buyers see them once you say where you deliver/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^enquiries$/i })).toHaveAttribute('href', '/seller/enquiries');
    expect(screen.queryByText(/Add the materials you sell/i)).toBeNull();
  });
});
