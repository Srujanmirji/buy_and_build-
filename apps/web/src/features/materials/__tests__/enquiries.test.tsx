import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes, useLocation } from 'react-router';
import { MaterialsPage } from '../routes/MaterialsPage';
import { MaterialProductDetailPage } from '../routes/MaterialProductDetailPage';
import * as sellerShopRoute from '../routes/SellerShopPage';
import { readEnquiryList } from '../enquiry-list';
import { ApiError } from '../../../shared/api/problem';
import { clearSession } from '../../../shared/stores/session.store';
import { signInAsAdmin, signInAsBuyer } from '../../../test/sessionTestUtils';
import { listMarkupFaults } from '../../../test/list-markup';

/**
 * Materials while ordering is off: buyers see price ranges, never one seller's
 * exact price, and send enquiries to the sellers they pick instead of filling
 * a cart.
 */
vi.mock('../../../shared/api/orders.api', async () => {
  const { facetsFrom, pagedFrom } = await import('../../../test/catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return { fetchCatalogue, fetchCataloguePage: pagedFrom(fetchCatalogue), fetchCatalogueFacets: facetsFrom(fetchCatalogue) };
});

vi.mock('../../../shared/api/marketplace.api', () => ({
  fetchSellersNearby: vi.fn(),
  fetchSellerShop: vi.fn(),
  fetchSellersStocking: vi.fn(),
  fetchProductOptions: vi.fn(),
  sendMaterialEnquiry: vi.fn(),
}));

const { SellerShopPage } = sellerShopRoute;

const SELLER_A = '6f1c2a54-1d1e-4a37-9b55-0c8f7d3e2a10';
const SELLER_B = '7a2d3b65-2e2f-4b48-8c66-1d9f8e4f3b21';
const SELLER_C = '8b3e4c76-3f3a-4c59-9d77-2eaf9f5a4c32';

const offer = (sellerId: string, sellerName: string, pricePaise: number) => ({
  id: 'uuid-mat-101',
  offerId: `offer-${sellerId}`,
  sellerId,
  sellerName,
  skuCode: 'mat-101',
  name: 'UltraTech Super Cement',
  category: 'cement' as const,
  categoryName: 'Cement & binders',
  brand: 'ultratech',
  brandName: 'UltraTech',
  specification: '50kg bag',
  pricePaise,
  priceRange: { lowPaise: 36000, highPaise: 41000 },
  mrpPaise: null,
  unit: 'bag',
  gstRateBp: 2800,
  inStock: true,
  minOrderQty: 1,
  imageUrl: null,
  badge: null,
  deliveryTime: null,
  isQrVerified: false,
  ratingCount: 0,
  averageRating: null,
});

const CATALOGUE = [offer(SELLER_A, 'Sri Basaveshwar Traders', 36500), offer(SELLER_B, 'Hubli Building Mart', 40500)];

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.pathname + location.search + location.hash}</p>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/materials" element={<MaterialsPage />} />
        <Route path="/materials/sellers/:sellerId" element={<SellerShopPage />} />
        <Route path="/materials/:productId" element={<MaterialProductDetailPage />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  vi.clearAllMocks();
  const { fetchCatalogue } = await import('../../../shared/api/orders.api');
  vi.mocked(fetchCatalogue).mockResolvedValue(CATALOGUE as never);
  const api = await import('../../../shared/api/marketplace.api');
  vi.mocked(api.fetchSellersNearby).mockResolvedValue({ items: [] });
  vi.mocked(api.fetchProductOptions).mockResolvedValue({ group: null });
  vi.mocked(api.fetchSellersStocking).mockResolvedValue({
    items: [
      { id: SELLER_B, businessName: 'Hubli Building Mart', inStock: true },
      { id: SELLER_A, businessName: 'Sri Basaveshwar Traders', inStock: true },
      { id: SELLER_C, businessName: 'Dharwad Cement Depot', inStock: false },
    ],
  });
  vi.mocked(api.sendMaterialEnquiry).mockResolvedValue({
    sentTo: [
      { sellerId: SELLER_B, businessName: 'Hubli Building Mart' },
      { sellerId: SELLER_A, businessName: 'Sri Basaveshwar Traders' },
    ],
    alreadySent: [],
  });
});

afterEach(() => clearSession());

beforeEach(() => localStorage.clear());

describe('the materials listing', () => {
  it('shows one row per product with a range and Add to list, and no cart or exact price', async () => {
    renderAt('/materials?view=all&layout=list');

    const rows = await screen.findAllByTestId('product-row');
    expect(rows).toHaveLength(1);
    expect(within(rows[0]!).getByText('₹360 – ₹410')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('2 sellers near you')).toBeInTheDocument();
    expect(within(rows[0]!).getByRole('button', { name: 'Add UltraTech Super Cement to your list' })).toBeInTheDocument();
    expect(screen.queryByText(/₹365/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add to Order/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Cart/ })).not.toBeInTheDocument();
  });

  it('says Add to list on a grid card, naming the product to a screen reader', async () => {
    renderAt('/materials?view=all');

    const button = await screen.findByRole('button', { name: 'Add UltraTech Super Cement to your list' });
    expect(button).toHaveTextContent(/^Add to list$/);
  });

  it('sends a signed-in buyer’s enquiry to the sellers they keep ticked', async () => {
    signInAsBuyer();
    const user = userEvent.setup();
    const { sendMaterialEnquiry } = await import('../../../shared/api/marketplace.api');
    renderAt('/materials/mat-101');

    await user.click(await screen.findByRole('button', { name: 'Enquire with all sellers' }));
    const dialog = await screen.findByRole('dialog');
    // Everyone who sells it comes ticked, the one with none in stock too.
    const hubli = await within(dialog).findByRole('checkbox', { name: /Hubli Building Mart/ });
    expect(hubli).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: /Dharwad Cement Depot/ })).toBeChecked();
    // Names only: no seller's price in the picker.
    expect(within(dialog).queryByText(/₹/)).not.toBeInTheDocument();

    await user.click(hubli);
    await user.click(within(dialog).getByRole('checkbox', { name: /Dharwad Cement Depot/ }));
    await user.type(within(dialog).getByLabelText(/Quantity, in bag/), '50');
    await user.click(within(dialog).getByRole('button', { name: 'Send to 1 seller' }));

    expect(sendMaterialEnquiry).toHaveBeenCalledWith({
      pincode: '580020',
      sellerIds: [SELLER_A],
      skuCode: 'mat-101',
      quantity: 50,
    });
    expect(await screen.findByText('Enquiry sent')).toBeInTheDocument();
  });

  it('asks a signed-out buyer to sign in before anything is sent', async () => {
    const user = userEvent.setup();
    const { sendMaterialEnquiry } = await import('../../../shared/api/marketplace.api');
    renderAt('/materials/mat-101');

    await user.click(await screen.findByRole('button', { name: 'Enquire with all sellers' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('checkbox', { name: /Hubli Building Mart/ });
    await user.click(within(dialog).getByRole('button', { name: 'Sign in and send to 3 sellers' }));

    expect(sendMaterialEnquiry).not.toHaveBeenCalled();
    expect(await screen.findByText('Sign in to send your enquiry')).toBeInTheDocument();
  });

  it('ticks every seller when all are out of stock, and with none ticked the button says to pick one', async () => {
    const user = userEvent.setup();
    const { fetchSellersStocking } = await import('../../../shared/api/marketplace.api');
    vi.mocked(fetchSellersStocking).mockResolvedValue({
      items: [
        { id: SELLER_A, businessName: 'Sri Basaveshwar Traders', inStock: false },
        { id: SELLER_B, businessName: 'Hubli Building Mart', inStock: false },
      ],
    });
    renderAt('/materials/mat-101');

    await user.click(await screen.findByRole('button', { name: 'Enquire with all sellers' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('button', { name: 'Sign in and send to 2 sellers' })).toBeEnabled();

    await user.click(within(dialog).getByRole('checkbox', { name: /Sri Basaveshwar Traders/ }));
    await user.click(within(dialog).getByRole('checkbox', { name: /Hubli Building Mart/ }));
    expect(within(dialog).getByRole('button', { name: 'Pick a seller to send' })).toBeDisabled();
    expect(within(dialog).queryByText(/0 sellers/)).not.toBeInTheDocument();
  });

  it('offers nothing to send when nobody near the buyer sells it', async () => {
    const user = userEvent.setup();
    const { fetchSellersStocking } = await import('../../../shared/api/marketplace.api');
    vi.mocked(fetchSellersStocking).mockResolvedValue({ items: [] });
    // At our own price, with no shop behind it: that card keeps Enquire.
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([{ ...CATALOGUE[0]!, sellerId: null, sellerName: null }] as never);
    renderAt('/materials?view=all&layout=list');

    await user.click(await screen.findByRole('button', { name: /Enquire now/ }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(/No seller near 580020 sells this yet/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /[Ss]end|Pick/ })).not.toBeInTheDocument();
  });
});

describe('sellers near you', () => {
  it('shows each seller with three products as ranges and a link to their page', async () => {
    const { fetchSellersNearby } = await import('../../../shared/api/marketplace.api');
    vi.mocked(fetchSellersNearby).mockResolvedValue({
      items: [
        {
          id: SELLER_A,
          businessName: 'Sri Basaveshwar Traders',
          productCount: 12,
          categories: [{ slug: 'cement', name: 'Cement & binders' }],
          products: [
            {
              skuCode: 'mat-101',
              name: 'UltraTech Super Cement',
              brandName: 'UltraTech',
              category: 'cement',
              categoryName: 'Cement & binders',
              unit: 'bag',
              imageUrl: null,
              inStock: true,
              priceRange: { lowPaise: 34000, highPaise: 39000 },
            },
          ],
        },
      ],
    });
    renderAt('/materials');

    const card = await screen.findByTestId('seller-card');
    expect(within(card).getByText('Sri Basaveshwar Traders')).toBeInTheDocument();
    expect(within(card).getByText('₹340 – ₹390')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /See all 12/ })).toHaveAttribute(
      'href',
      `/materials/sellers/${SELLER_A}`,
    );
  });

  it('draws no empty box on a seller with nothing in stock to feature', async () => {
    const { fetchSellersNearby } = await import('../../../shared/api/marketplace.api');
    vi.mocked(fetchSellersNearby).mockResolvedValue({
      items: [{ id: SELLER_A, businessName: 'Sri Basaveshwar Traders', productCount: 12, categories: [], products: [] }],
    });
    renderAt('/materials');

    const card = await screen.findByTestId('seller-card');
    expect(within(card).queryByRole('list')).not.toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Enquire' })).toBeInTheDocument();
  });

  it('says so when no seller serves the pincode', async () => {
    renderAt('/materials');

    expect(await screen.findByText('No sellers serve 580020 yet')).toBeInTheDocument();
    // It may be a stand-in for a city picked by name, so ask for the buyer's own.
    expect(screen.getByText(/If 580020 is not your own pincode/)).toBeInTheDocument();
  });

  it('sends a bulk enquiry to the support form, not the top of the help page', async () => {
    renderAt('/materials');

    expect(await screen.findByRole('link', { name: 'Ask for a bulk price' })).toHaveAttribute(
      'href',
      '/support?about=Bulk%20order#ticket',
    );
  });
});

describe("a seller's page", () => {
  const page = {
    seller: {
      id: SELLER_A,
      businessName: 'Sri Basaveshwar Traders',
      productCount: 2,
      categories: [
        { slug: 'cement', name: 'Cement & binders', productCount: 1 },
        { slug: 'steel', name: 'Steel & TMT', productCount: 1 },
      ],
    },
    items: [
      {
        skuCode: 'mat-101',
        name: 'UltraTech Super Cement',
        brandName: 'UltraTech',
        category: 'cement',
        categoryName: 'Cement & binders',
        unit: 'bag',
        imageUrl: null,
        inStock: true,
        priceRange: { lowPaise: 34000, highPaise: 39000 },
      },
    ],
    total: 1,
    page: 1,
    limit: 24,
  };

  it('lists what they sell and filters by category in the URL', async () => {
    const { fetchSellerShop } = await import('../../../shared/api/marketplace.api');
    vi.mocked(fetchSellerShop).mockResolvedValue(page);
    const user = userEvent.setup();
    renderAt(`/materials/sellers/${SELLER_A}`);

    expect(await screen.findByRole('heading', { name: 'Sri Basaveshwar Traders' })).toBeInTheDocument();
    expect(screen.getByText('₹340 – ₹390')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Steel & TMT/ }));
    expect(screen.getByTestId('where')).toHaveTextContent(`/materials/sellers/${SELLER_A}?category=steel`);
    expect(fetchSellerShop).toHaveBeenLastCalledWith(SELLER_A, {
      pincode: '580020',
      category: 'steel',
      page: 1,
      limit: 24,
    });
  });

  it('changes category without asking the server again whether the shop exists', async () => {
    const { fetchSellerShop } = await import('../../../shared/api/marketplace.api');
    vi.mocked(fetchSellerShop).mockResolvedValue(page);
    const user = userEvent.setup();
    const { default: Component, ...route } = sellerShopRoute;
    const router = createMemoryRouter(
      [{ path: '/materials/sellers/:sellerId', ...route, Component, HydrateFallback: () => null }],
      { initialEntries: [`/materials/sellers/${SELLER_A}`] },
    );
    render(<RouterProvider router={router} />);
    await screen.findByRole('heading', { name: 'Sri Basaveshwar Traders' });
    const existenceChecks = () => vi.mocked(fetchSellerShop).mock.calls.filter(([, query]) => query.limit === 1).length;
    expect(existenceChecks()).toBe(1);

    await user.click(screen.getByRole('button', { name: /Steel & TMT/ }));
    expect(await screen.findByRole('heading', { name: 'Sri Basaveshwar Traders' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?category=steel');
    expect(existenceChecks()).toBe(1);
  });

  it('adds a product to the list from the shop, remembering the shop', async () => {
    const api = await import('../../../shared/api/marketplace.api');
    vi.mocked(api.fetchSellerShop).mockResolvedValue(page);
    const user = userEvent.setup();
    renderAt(`/materials/sellers/${SELLER_A}`);

    await user.click(await screen.findByRole('button', { name: /Add .* to your list/ }));

    expect(readEnquiryList()).toEqual([{ skuCode: 'mat-101', quantity: null, sellerId: SELLER_A }]);
    expect(screen.getByRole('link', { name: 'Your list (1)' })).toHaveAttribute('href', '/materials/list');
    expect(screen.getByRole('button', { name: 'Enquire with this shop' })).toBeInTheDocument();
  });

  // The cart's viewers have no list: their row still asks that shop alone.
  it('enquires about one product with that seller only, where there is no list', async () => {
    signInAsAdmin();
    const api = await import('../../../shared/api/marketplace.api');
    vi.mocked(api.fetchSellerShop).mockResolvedValue(page);
    const user = userEvent.setup();
    renderAt(`/materials/sellers/${SELLER_A}`);

    await user.click(await screen.findByRole('button', { name: /Enquire now/ }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Send to 1 seller' }));

    expect(api.fetchSellersStocking).not.toHaveBeenCalled();
    expect(api.sendMaterialEnquiry).toHaveBeenCalledWith({ pincode: '580020', sellerIds: [SELLER_A], skuCode: 'mat-101' });
  });

  it('says the seller does not serve this pincode when the server cannot find them here', async () => {
    const { fetchSellerShop } = await import('../../../shared/api/marketplace.api');
    vi.mocked(fetchSellerShop).mockRejectedValue(new ApiError(404, 'Not here'));
    renderAt(`/materials/sellers/${SELLER_A}`);

    expect(await screen.findByText('This seller does not serve 580020')).toBeInTheDocument();
  });
});

describe('the product page', () => {
  it('adds to the list as its main button, with Enquire beside it', async () => {
    const user = userEvent.setup();
    renderAt('/materials/mat-101');

    await user.click(await screen.findByRole('button', { name: 'Add UltraTech Super Cement to your list' }));

    expect(readEnquiryList()).toEqual([{ skuCode: 'mat-101', quantity: null }]);
    expect(screen.getByRole('link', { name: /See your list/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enquire with all sellers' })).toBeInTheDocument();
  });

  it("lists each seller near you with their exact price and stock, cheapest first, and no dispatch time", async () => {
    const api = await import('../../../shared/api/marketplace.api');
    vi.mocked(api.fetchSellersStocking).mockResolvedValue({
      items: [
        { id: SELLER_A, businessName: 'Sri Basaveshwar Traders', inStock: true, pricePaise: 36500, stockQty: 1000, dispatchDays: 0 },
        { id: SELLER_B, businessName: 'Hubli Building Mart', inStock: true, pricePaise: 40500, stockQty: null, dispatchDays: 3 },
        { id: SELLER_C, businessName: 'Dharwad Cement Depot', inStock: false, pricePaise: 35000, stockQty: 0, dispatchDays: null },
      ],
    });
    renderAt('/materials/mat-101');

    const panel = await screen.findByTestId('product-enquiry-panel');
    // The cheapest seller who has it is picked to start with: ₹365 with 28% GST is ₹467.20.
    expect(await within(panel).findByTestId('selected-price')).toHaveTextContent('₹467.20');
    expect(panel).toHaveTextContent('From Sri Basaveshwar Traders');
    const facts = within(panel).getByTestId('picked-seller-facts');
    expect(facts).toHaveTextContent('Stock1,000 bag');
    // Nothing can be ordered here, so nothing says when it would be sent.
    expect(panel).not.toHaveTextContent(/dispatch/i);
    expect(within(panel).getByTestId('tax-strip')).toHaveTextContent('GST: 28%');
    expect(listMarkupFaults(document.body)).toEqual([]);
    const rows = within(within(panel).getByTestId('product-sellers')).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/Sri Basaveshwar Traders.*1,000 bag in stock₹467\.20/),
      expect.stringMatching(/Hubli Building Mart.*In stock₹518\.40/),
      expect.stringMatching(/Dharwad Cement Depot.*Out of stock now.*₹448/),
    ]);
    // Still no way to call them from here: that is an enquiry.
    expect(panel).not.toHaveTextContent(/\+91|98\d{8}/);
    expect(screen.queryByRole('button', { name: /Add to Order/ })).not.toBeInTheDocument();
    // One button for all of them, and one on each seller's row.
    expect(within(panel).getByRole('button', { name: 'Enquire with all sellers' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Enquire with Hubli Building Mart' })).toBeInTheDocument();
  });

  it('falls back to the range and seller names when prices cannot be loaded, and tries again', async () => {
    const api = await import('../../../shared/api/marketplace.api');
    vi.mocked(api.fetchSellersStocking).mockRejectedValueOnce(new Error('offline'));
    renderAt('/materials/mat-101');

    const panel = await screen.findByTestId('product-enquiry-panel');
    expect(await within(panel).findByText('Prices could not be loaded.')).toBeInTheDocument();
    expect(within(panel).getByText('₹360 – ₹410')).toBeInTheDocument();
    expect(within(panel).getByText('Hubli Building Mart')).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole('button', { name: 'Try again' }));
    // The second try answers: the full list, the out-of-stock seller included.
    expect(await within(panel).findByText('Dharwad Cement Depot')).toBeInTheDocument();
    expect(within(panel).queryByText('Prices could not be loaded.')).not.toBeInTheDocument();
  });

  it('picking a seller shows their price and stock; each seller has an Enquire of their own', async () => {
    const api = await import('../../../shared/api/marketplace.api');
    vi.mocked(api.fetchSellersStocking).mockResolvedValue({
      items: [
        { id: SELLER_A, businessName: 'Sri Basaveshwar Traders', inStock: true, pricePaise: 36500, stockQty: 1000, dispatchDays: 0 },
        { id: SELLER_B, businessName: 'Hubli Building Mart', inStock: true, pricePaise: 40500, stockQty: 250, dispatchDays: 3 },
      ],
    });
    renderAt('/materials/mat-101');

    const panel = await screen.findByTestId('product-enquiry-panel');
    fireEvent.click(await within(panel).findByRole('radio', { name: /Hubli Building Mart/ }));

    expect(within(panel).getByTestId('selected-price')).toHaveTextContent('₹518.40');
    expect(within(panel).getByTestId('picked-seller-facts')).toHaveTextContent('Stock250 bag');

    // Picking only compares: the big button still asks every seller who has it.
    fireEvent.click(within(panel).getByRole('button', { name: 'Enquire with all sellers' }));
    let dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('checkbox', { name: /Hubli Building Mart/ })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: /Sri Basaveshwar Traders/ })).toBeChecked();
    expect(within(dialog).getByRole('textbox', { name: /Anything else/ })).toHaveClass('placeholder:text-slate-600');
    fireEvent.click(within(dialog).getByRole('button', { name: /Close|Cancel/ }));

    // A seller's own button asks that seller only.
    fireEvent.click(within(panel).getByRole('button', { name: 'Enquire with Sri Basaveshwar Traders' }));
    dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('checkbox', { name: /Sri Basaveshwar Traders/ })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: /Hubli Building Mart/ })).not.toBeChecked();
  });

  it.each(['-5', '0', '1.5', '1000001'])('says so under the box when the quantity is %s, and sends nothing', async (typed) => {
    const { sendMaterialEnquiry } = await import('../../../shared/api/marketplace.api');
    signInAsBuyer();
    renderAt('/materials/mat-101');
    fireEvent.click(await screen.findByRole('button', { name: 'Enquire with all sellers' }));

    const dialog = await screen.findByRole('dialog');
    const quantity = within(dialog).getByLabelText(/Quantity, in bag/);
    fireEvent.input(quantity, { target: { value: typed } });
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Send to 3 sellers' }));

    expect(quantity).toBeInvalid();
    expect(quantity).toHaveAccessibleDescription('Enter a whole number from 1 to 10,00,000, or leave it empty.');
    expect(quantity).toHaveFocus();
    expect(sendMaterialEnquiry).not.toHaveBeenCalled();

    // The message goes with the next key, and a whole number is sent as typed.
    fireEvent.input(quantity, { target: { value: '200' } });
    expect(quantity).toBeValid();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send to 3 sellers' }));
    await screen.findByText(/your name\s+and number/);
    expect(sendMaterialEnquiry).toHaveBeenCalledWith(expect.objectContaining({ quantity: 200 }));
  });

  it('asks for a right quantity before asking a visitor to sign in', async () => {
    renderAt('/materials/mat-101');
    fireEvent.click(await screen.findByRole('button', { name: 'Enquire with all sellers' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.input(within(dialog).getByLabelText(/Quantity, in bag/), { target: { value: '-5' } });
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Sign in and send to 3 sellers' }));

    expect(within(dialog).getByText(/Enter a whole number from 1/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Sign in to send your enquiry' })).not.toBeInTheDocument();
  });

  it('asks as many sellers as one enquiry can reach when more than that sell it', async () => {
    const api = await import('../../../shared/api/marketplace.api');
    vi.mocked(api.fetchSellersStocking).mockResolvedValue({
      items: Array.from({ length: 6 }, (_, index) => ({
        id: `seller-${index}`,
        businessName: `Shop ${index}`,
        inStock: true,
        pricePaise: 36500 + index,
      })),
    });
    renderAt('/materials/mat-101');

    fireEvent.click(await screen.findByRole('button', { name: 'Enquire with 5 sellers' }));
    expect(await screen.findByRole('button', { name: 'Sign in and send to 5 sellers' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enquire with all sellers' })).not.toBeInTheDocument();
  });

  it('sorts the sellers from the address, and keeps the choice in it', async () => {
    const api = await import('../../../shared/api/marketplace.api');
    vi.mocked(api.fetchSellersStocking).mockResolvedValue({
      items: [
        { id: SELLER_A, businessName: 'Sri Basaveshwar Traders', inStock: true, pricePaise: 36500, stockQty: null, dispatchDays: 4 },
        { id: SELLER_B, businessName: 'Hubli Building Mart', inStock: true, pricePaise: 40500, stockQty: null, dispatchDays: 1 },
      ],
    });
    renderAt('/materials/mat-101?sellers=price_desc');

    const sellers = await screen.findByTestId('product-sellers');
    const names = () => within(sellers).getAllByRole('radio').map((radio) => radio.closest('label')?.textContent ?? '');
    await within(sellers).findByRole('radio', { name: /Hubli/ });
    expect(names()[0]).toMatch(/Hubli Building Mart/);

    fireEvent.change(within(sellers).getByRole('combobox', { name: 'Sort sellers' }), { target: { value: 'price_asc' } });
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/materials\/mat-101$/);
    expect(names()[0]).toMatch(/Sri Basaveshwar Traders/);

    fireEvent.change(within(sellers).getByRole('combobox', { name: 'Sort sellers' }), { target: { value: 'price_desc' } });
    expect(screen.getByTestId('where')).toHaveTextContent('/materials/mat-101?sellers=price_desc');
    expect(names()[0]).toMatch(/Hubli Building Mart/);
  });

  it('opens a shared address with the old dispatch sort, cheapest first', async () => {
    const api = await import('../../../shared/api/marketplace.api');
    vi.mocked(api.fetchSellersStocking).mockResolvedValue({
      items: [
        { id: SELLER_A, businessName: 'Sri Basaveshwar Traders', inStock: true, pricePaise: 36500, stockQty: null, dispatchDays: 4 },
        { id: SELLER_B, businessName: 'Hubli Building Mart', inStock: true, pricePaise: 40500, stockQty: null, dispatchDays: 1 },
      ],
    });
    renderAt('/materials/mat-101?sellers=dispatch');

    const sellers = await screen.findByTestId('product-sellers');
    const radios = await within(sellers).findAllByRole('radio');
    expect(radios[0]?.closest('label')).toHaveTextContent('Sri Basaveshwar Traders');
    const sort = within(sellers).getByRole('combobox', { name: 'Sort sellers' });
    expect(sort).toHaveValue('price_asc');
    expect(within(sort).queryByRole('option', { name: /dispatch/i })).not.toBeInTheDocument();
  });

  it('shows a picker for each option, each choice a link to that option', async () => {
    const api = await import('../../../shared/api/marketplace.api');
    vi.mocked(api.fetchProductOptions).mockResolvedValue({
      group: {
        name: 'UltraTech Cement',
        optionNames: ['Grade', 'Pack'],
        options: [
          { skuCode: 'mat-101', values: { Grade: 'OPC 53', Pack: '50 kg' } },
          { skuCode: 'mat-102', values: { Grade: 'PPC', Pack: '50 kg' } },
          { skuCode: 'mat-103', values: { Grade: 'OPC 53', Pack: '25 kg' } },
        ],
      },
    });
    renderAt('/materials/mat-101');

    const picker = await screen.findByTestId('product-option-picker');
    expect(within(picker).getByRole('link', { name: 'Grade OPC 53' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByTestId('product-code')).toHaveTextContent('Code: mat-101');
    expect(within(picker).getByRole('link', { name: 'Grade PPC' })).toHaveAttribute('href', '/materials/mat-102');
    // Changing the pack keeps the grade.
    expect(within(picker).getByRole('link', { name: 'Pack 25 kg' })).toHaveAttribute('href', '/materials/mat-103');
    // Every choice here comes with OPC 53, so none is greyed.
    expect(within(picker).getAllByRole('link').every((link) => link.dataset.available === 'true')).toBe(true);
  });

  it('greys a choice that does not come with the others chosen, and it still opens the nearest', async () => {
    const api = await import('../../../shared/api/marketplace.api');
    vi.mocked(api.fetchProductOptions).mockResolvedValue({
      group: {
        name: 'UltraTech Cement',
        optionNames: ['Grade', 'Pack'],
        options: [
          { skuCode: 'mat-101', values: { Grade: 'OPC 53', Pack: '50 kg' } },
          { skuCode: 'mat-102', values: { Grade: 'PPC', Pack: '50 kg' } },
          { skuCode: 'mat-103', values: { Grade: 'PPC', Pack: '25 kg' } },
        ],
      },
    });
    // On OPC 53 50 kg: OPC 53 has no 25 kg; only PPC does.
    renderAt('/materials/mat-101');

    const picker = await screen.findByTestId('product-option-picker');
    const pack25 = within(picker).getByRole('link', { name: /Pack 25 kg, not with this choice/ });
    expect(pack25).toHaveAttribute('data-available', 'false');
    expect(pack25).toHaveAttribute('href', '/materials/mat-103');
    // It still opens, so its words are the full grey, never a faded one.
    expect(pack25).toHaveClass('text-on-surface-variant');
    expect(within(picker).getByRole('link', { name: 'Grade OPC 53' })).toHaveAttribute('data-available', 'true');
  });

  it('lists packs from millilitres to litres, however the server sent them', async () => {
    const api = await import('../../../shared/api/marketplace.api');
    vi.mocked(api.fetchProductOptions).mockResolvedValue({
      group: {
        name: 'Apex Ultima',
        optionNames: ['Pack'],
        options: [
          { skuCode: 'mat-101', values: { Pack: '1 L' } },
          { skuCode: 'mat-102', values: { Pack: '20 L' } },
          { skuCode: 'mat-103', values: { Pack: '200 ml' } },
        ],
      },
    });
    renderAt('/materials/mat-101');

    const picker = await screen.findByTestId('product-option-picker');
    expect(within(picker).getAllByRole('link').map((link) => link.textContent)).toEqual(['200 ml', '1 L', '20 L']);
  });

  it('cuts a long row to its first few and the chosen one, with the rest and a search one press away', async () => {
    const api = await import('../../../shared/api/marketplace.api');
    vi.mocked(api.fetchProductOptions).mockResolvedValue({
      group: {
        name: 'Laminates',
        optionNames: ['Design'],
        // The product shown is the last of 30.
        options: Array.from({ length: 30 }, (_, i) => ({
          skuCode: i === 29 ? 'mat-101' : `lam-${i}`,
          values: { Design: i === 29 ? 'Walnut' : `Oak ${i + 1}` },
        })),
      },
    });
    renderAt('/materials/mat-101');

    const picker = await screen.findByTestId('product-option-picker');
    const shown = () => within(picker).getAllByRole('link').map((link) => link.textContent);
    expect(shown()).toEqual(['Oak 1', 'Oak 2', 'Oak 3', 'Oak 4', 'Oak 5', 'Oak 6', 'Oak 7', 'Oak 8', 'Walnut']);
    expect(within(picker).getByRole('group', { name: 'Design: Walnut' })).toBeInTheDocument();
    expect(within(picker).queryByRole('searchbox')).toBeNull();

    fireEvent.click(within(picker).getByRole('button', { name: 'Show all 30' }));
    expect(shown()).toHaveLength(30);

    const search = within(picker).getByRole('searchbox', { name: 'Search Design' });
    expect(search).toHaveClass('placeholder:text-slate-600');
    fireEvent.change(search, { target: { value: 'oak 2' } });
    expect(shown()).toEqual(['Oak 2', ...Array.from({ length: 10 }, (_, i) => `Oak ${20 + i}`)]);
    fireEvent.change(search, { target: { value: 'teak' } });
    expect(within(picker).getByText('Nothing matches “teak”.')).toBeInTheDocument();

    fireEvent.click(within(picker).getByRole('button', { name: 'Show fewer' }));
    expect(shown()).toHaveLength(9);
  });

  it('takes the buyer to the support form when no seller serves them', async () => {
    const { fetchSellersStocking } = await import('../../../shared/api/marketplace.api');
    vi.mocked(fetchSellersStocking).mockResolvedValue({ items: [] });
    const user = userEvent.setup();
    renderAt('/materials/mat-101');

    await user.click(await screen.findByRole('button', { name: 'Ask our team' }));

    expect(screen.getByTestId('where')).toHaveTextContent('/support?about=UltraTech%20Super%20Cement#ticket');
  });

  it('shows no picker for a product without options', async () => {
    renderAt('/materials/mat-101');

    await screen.findByTestId('product-enquiry-panel');
    expect(screen.queryByTestId('product-option-picker')).not.toBeInTheDocument();
  });
});

describe('a product at our own price, with no seller', () => {
  beforeEach(async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([
      { ...offer(SELLER_A, '', 36500), sellerId: null, sellerName: null },
    ] as never);
    const api = await import('../../../shared/api/marketplace.api');
    vi.mocked(api.fetchSellersStocking).mockResolvedValue({ items: [] });
  });

  it('is listed with its range and "Estimated price", and no seller count', async () => {
    renderAt('/materials?view=all&layout=list');

    const row = await screen.findByTestId('product-row');
    expect(row).toHaveTextContent('₹360 – ₹410');
    expect(within(row).getByText('Estimated price')).toBeInTheDocument();
    expect(row).toHaveTextContent('/bag incl. GST');
    expect(row).not.toHaveTextContent(/estimated range|sellers? near you/);
  });

  it('is not featured as coming from sellers who serve the pincode', async () => {
    renderAt('/materials');

    const featured = await screen.findByTestId('featured-products');
    await within(featured).findByRole('link', { name: /UltraTech Super Cement/ });
    expect(featured).not.toHaveTextContent(/from sellers who serve your pincode/);
  });

  it('promises no seller and no call on its own page', async () => {
    renderAt('/materials/mat-101');

    await screen.findByTestId('product-enquiry-panel');
    expect(screen.queryByText('In stock near you')).not.toBeInTheDocument();
    expect(screen.queryByText('How buying works')).not.toBeInTheDocument();
    expect(screen.queryByText(/when they call|on that call|Verified shops that serve/)).not.toBeInTheDocument();
  });

  it('is not called out of stock when nobody has priced it', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    const unpriced = { offerId: null, sellerId: null, sellerName: null, pricePaise: null, priceRange: null, inStock: null, minOrderQty: null };
    vi.mocked(fetchCatalogue).mockResolvedValue([{ ...CATALOGUE[0], ...unpriced }] as never);
    renderAt('/materials/mat-101');

    expect(await screen.findByRole('heading', { level: 1, name: 'UltraTech Super Cement' })).toBeInTheDocument();
    expect(screen.queryByText(/out of stock/i)).toBeNull();
    expect(screen.queryByText('Stock status')).toBeNull();
  });

  it('promises no call in the enquiry form once nobody turns out to sell it', async () => {
    const user = userEvent.setup();
    renderAt('/materials?view=all&layout=list');

    await user.click(await screen.findByRole('button', { name: /Enquire now/ }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(/No seller near 580020 sells this yet/)).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent(/who sell this|call you with a price/);
  });
});
