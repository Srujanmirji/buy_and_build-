import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { MaterialsPage } from '../routes/MaterialsPage';
import { MaterialProductDetailPage } from '../routes/MaterialProductDetailPage';
import { SellerShopPage } from '../routes/SellerShopPage';
import { ApiError } from '../../../shared/api/problem';
import { clearSession } from '../../../shared/stores/session.store';
import { signInAsBuyer } from '../../../test/sessionTestUtils';

/**
 * Materials while ordering is off: buyers see price ranges, never one seller's
 * exact price, and send enquiries to the sellers they pick instead of filling
 * a cart.
 */
vi.mock('../../../shared/api/orders.api', async () => {
  const { pagedFrom } = await import('../../../test/catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return { fetchCatalogue, fetchCataloguePage: pagedFrom(fetchCatalogue) };
});

vi.mock('../../../shared/api/marketplace.api', () => ({
  fetchSellersNearby: vi.fn(),
  fetchSellerShop: vi.fn(),
  fetchSellersStocking: vi.fn(),
  sendMaterialEnquiry: vi.fn(),
}));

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
  return <p data-testid="where">{location.pathname + location.search}</p>;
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

describe('the materials listing', () => {
  it('shows one row per product with a range and Enquire, and no cart or exact price', async () => {
    renderAt('/materials?view=all');

    const rows = await screen.findAllByTestId('product-row');
    expect(rows).toHaveLength(1);
    expect(within(rows[0]!).getByText('₹360 – ₹410')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('2 sellers near you')).toBeInTheDocument();
    expect(within(rows[0]!).getByRole('button', { name: /Enquire now/ })).toBeInTheDocument();
    expect(screen.queryByText(/₹365/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add to Order/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Cart/ })).not.toBeInTheDocument();
  });

  it('sends a signed-in buyer’s enquiry to the sellers they keep ticked', async () => {
    signInAsBuyer();
    const user = userEvent.setup();
    const { sendMaterialEnquiry } = await import('../../../shared/api/marketplace.api');
    renderAt('/materials?view=all');

    await user.click(await screen.findByRole('button', { name: /Enquire now/ }));
    const dialog = await screen.findByRole('dialog');
    // The ones in stock come ticked; the out-of-stock one does not.
    const hubli = await within(dialog).findByRole('checkbox', { name: /Hubli Building Mart/ });
    expect(hubli).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: /Dharwad Cement Depot/ })).not.toBeChecked();
    // Names only: no seller's price in the picker.
    expect(within(dialog).queryByText(/₹/)).not.toBeInTheDocument();

    await user.click(hubli);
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
    renderAt('/materials?view=all');

    await user.click(await screen.findByRole('button', { name: /Enquire now/ }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('checkbox', { name: /Hubli Building Mart/ });
    await user.click(within(dialog).getByRole('button', { name: 'Sign in and send to 2 sellers' }));

    expect(sendMaterialEnquiry).not.toHaveBeenCalled();
    expect(await screen.findByText('Sign in to send your enquiry')).toBeInTheDocument();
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

  it('says so when no seller serves the pincode', async () => {
    renderAt('/materials');

    expect(await screen.findByText('No sellers serve 580020 yet')).toBeInTheDocument();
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

  it('enquires about one product with that seller only', async () => {
    signInAsBuyer();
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
  it('shows the range and who sells it, by name only', async () => {
    renderAt('/materials/mat-101');

    const panel = await screen.findByTestId('product-enquiry-panel');
    expect(within(panel).getByText('₹360 – ₹410')).toBeInTheDocument();
    expect(within(panel).getByText('Hubli Building Mart')).toBeInTheDocument();
    expect(within(panel).getByText('Sri Basaveshwar Traders')).toBeInTheDocument();
    expect(screen.queryByText(/₹365|₹405/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add to Order/ })).not.toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: /Enquire now/ })).toBeInTheDocument();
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
    renderAt('/materials?view=all');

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

  it('promises no call in the enquiry form once nobody turns out to sell it', async () => {
    const user = userEvent.setup();
    renderAt('/materials?view=all');

    await user.click(await screen.findByRole('button', { name: /Enquire now/ }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(/No seller near 580020 sells this yet/)).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent(/who sell this|call you with a price/);
  });
});
