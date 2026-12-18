import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { SellerMaterialsPage } from '../routes/SellerMaterialsPage';
import { setSession } from '../../../shared/stores/session.store';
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

/** One priced product, as the seller's own workspace returns it. */
const offer = (over: Record<string, unknown> = {}) => ({
  offerId: 'offer-1',
  skuId: 'sku-cement',
  skuCode: 'mat-101',
  name: 'UltraTech Cement',
  brand: 'UltraTech',
  unit: 'bag',
  gstRateBp: 2800,
  pricePaise: 39000,
  mrpPaise: null,
  inStock: true,
  stockQty: null,
  minOrderQty: 1,
  isActive: true,
  ...over,
});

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

function renderPage() {
  return render(
    <MemoryRouter>
      <SellerMaterialsPage />
    </MemoryRouter>,
  );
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

  test('says GST follows the product without naming a rate that can go stale', async () => {
    // Rates are set per product and change by notification. A rate written
    // into the copy (it once said cement is 28%) outlives the change.
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(workspace() as never);

    renderPage();

    const intro = await screen.findByText(/you do not add your own/i);
    expect(intro).toHaveTextContent(/GST/);
    expect(intro).not.toHaveTextContent(/\d\s*%/);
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
              status: 'more_info_required',
              referenceId: 'BNB-SELLER-2026-000001',
              reviewNotes: 'Your bank account name does not match your PAN.',
            } as never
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
        <StatusStep application={{ status: 'submitted' } as never} />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/BNB-SELLER-2026-8891/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Reference:/)).not.toBeInTheDocument();
  });

  test('says which slice of six hundred products is on screen', async () => {
    // The problem this solves: one research import took the catalogue from
    // twelve products to six hundred, and this screen asked for all of them.
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(workspace() as never);
    vi.spyOn(client, 'fetchSellableProducts').mockResolvedValue(
      productPage([CEMENT], { total: 613 }) as never,
    );

    renderPage();

    await waitFor(() =>
      expect(screen.getByTestId('seller-paging')).toHaveTextContent(/1–1 of 613/),
    );
  });

  test('a product he already prices says so on the row', async () => {
    // The question a returning seller has is "which of these am I selling",
    // and scanning six hundred rows for his own prices does not answer it.
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(workspace() as never);
    vi.spyOn(client, 'fetchSellableProducts').mockResolvedValue(
      productPage([{ ...CEMENT, myOfferId: 'offer-1', myPricePaise: 39000 }]) as never,
    );

    renderPage();

    expect(await screen.findByText(/you sell this/i)).toBeInTheDocument();
  });

  test('searching asks the server rather than filtering what arrived', async () => {
    // A browser cannot filter what it cannot hold. The debounce keeps it to one
    // request per pause, not one per keystroke.
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(workspace() as never);
    const fetchProducts = vi
      .spyOn(client, 'fetchSellableProducts')
      .mockResolvedValue(productPage([CEMENT]) as never);

    renderPage();

    await waitFor(() => expect(screen.getByLabelText(/find a product/i)).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/find a product/i), {
      target: { value: 'ultratech' },
    });

    await waitFor(() =>
      expect(fetchProducts).toHaveBeenCalledWith(expect.objectContaining({ q: 'ultratech' })),
    );
  });

  test('nothing matching says so rather than showing a blank list', async () => {
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(workspace() as never);
    vi.spyOn(client, 'fetchSellableProducts').mockResolvedValue(
      productPage([], { total: 0 }) as never,
    );

    renderPage();

    await waitFor(() =>
      expect(screen.getByTestId('seller-products-empty')).toBeInTheDocument(),
    );
  });

  test('leaving stock blank means "I do not count", not zero', async () => {
    // A fabricator making to order has no meaningful number. Sending 0 would
    // mark him sold out on a product he can make on demand.
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(workspace() as never);
    vi.spyOn(client, 'fetchSellableProducts').mockResolvedValue(productPage([CEMENT]) as never);
    const save = vi.spyOn(client, 'saveSellerOffer').mockResolvedValue(undefined as never);

    renderPage();

    fireEvent.change(await screen.findByLabelText(/your price for/i), {
      target: { value: '390' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sell this/i }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ stockQty: null })),
    );
  });

  test('a stock count is sent as a number the server can count down', async () => {
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(workspace() as never);
    vi.spyOn(client, 'fetchSellableProducts').mockResolvedValue(productPage([CEMENT]) as never);
    const save = vi.spyOn(client, 'saveSellerOffer').mockResolvedValue(undefined as never);

    renderPage();

    fireEvent.change(await screen.findByLabelText(/your price for/i), {
      target: { value: '390' },
    });
    fireEvent.change(screen.getByLabelText(/units in stock for/i), { target: { value: '40' } });
    fireEvent.click(screen.getByRole('button', { name: /sell this/i }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ stockQty: 40 })),
    );
  });

  test('a priced product says how many are left', async () => {
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(
      workspace({ offers: [offer({ skuId: CEMENT.id })] }) as never,
    );
    vi.spyOn(client, 'fetchSellableProducts').mockResolvedValue(
      productPage([{ ...CEMENT, myOfferId: 'o1', myPricePaise: 39000, myStockQty: 40 }]) as never,
    );

    renderPage();

    expect(await screen.findByText(/40 bag left/i)).toBeInTheDocument();
  });

  test('a seller who does not count is told so, not shown a zero', async () => {
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(
      workspace({ offers: [offer({ skuId: CEMENT.id })] }) as never,
    );
    vi.spyOn(client, 'fetchSellableProducts').mockResolvedValue(
      productPage([{ ...CEMENT, myOfferId: 'o1', myPricePaise: 39000, myStockQty: null }]) as never,
    );

    renderPage();

    expect(await screen.findByText(/not counted/i)).toBeInTheDocument();
  });

  test('an option is labelled with its product and values, and its dispatch time is saved', async () => {
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(workspace() as never);
    vi.spyOn(client, 'fetchSellableProducts').mockResolvedValue(
      productPage([
        {
          ...CEMENT,
          id: 'sku-tmt-8',
          name: 'JSW TMT 8mm',
          unit: 'kg',
          groupId: 'group-1',
          groupName: 'JSW Neosteel TMT Fe 550D',
          optionNames: ['Diameter', 'Grade'],
          optionValues: { Diameter: '8 mm', Grade: 'Fe 550D' },
          myOfferId: null,
          myPricePaise: null,
          myStockQty: null,
          myDispatchDays: null,
        },
      ]) as never,
    );
    const save = vi.spyOn(client, 'saveSellerOffer').mockResolvedValue(undefined as never);

    renderPage();

    expect(await screen.findByTestId('option-label')).toHaveTextContent('JSW Neosteel TMT Fe 550D · 8 mm / Fe 550D');
    fireEvent.change(screen.getByLabelText('Your price for JSW TMT 8mm, without GST'), { target: { value: '62' } });
    fireEvent.change(screen.getByLabelText('Days to dispatch JSW TMT 8mm'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sell this' }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ skuId: 'sku-tmt-8', pricePaise: 6200, dispatchDays: 3 })),
    );
  });

  test('a dispatch time over 60 days is refused before it is sent', async () => {
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(workspace() as never);
    vi.spyOn(client, 'fetchSellableProducts').mockResolvedValue(productPage([CEMENT]) as never);
    const save = vi.spyOn(client, 'saveSellerOffer').mockResolvedValue(undefined as never);

    renderPage();

    const name = (await screen.findAllByLabelText(/^Your price for /))[0]!.getAttribute('aria-label')!.replace('Your price for ', '').replace(', without GST', '');
    fireEvent.change(screen.getByLabelText(`Your price for ${name}, without GST`), { target: { value: '365' } });
    fireEvent.change(screen.getByLabelText(`Days to dispatch ${name}`), { target: { value: '90' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sell this' }));

    expect(await screen.findByText(/0 to 60 days/)).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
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

  test('is told the price goes in without GST, and what buyers will see', async () => {
    vi.spyOn(client, 'fetchSellerWorkspace').mockResolvedValue(workspace() as never);
    renderPage();
    const input = await screen.findByLabelText(/^Your price for .*without GST$/);
    fireEvent.change(input, { target: { value: '100' } });
    expect(screen.getByTestId('gst-hint')).toHaveTextContent(/about ₹\s?128 with GST/);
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
