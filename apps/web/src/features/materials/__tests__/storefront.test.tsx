import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { MaterialsPage } from '../routes/MaterialsPage';

/**
 * A bare /materials is the storefront; asking for anything turns it into the
 * listing. Both are in the URL, so a filtered link opens the listing directly.
 */
vi.mock('../../../shared/api/marketplace.api', () => ({
  fetchSellersNearby: vi.fn().mockResolvedValue({ items: [] }),
  fetchSellerShop: vi.fn(),
  fetchSellersStocking: vi.fn(),
  sendMaterialEnquiry: vi.fn(),
}));

vi.mock('../../../shared/api/orders.api', async () => {
  const { facetsFrom, pagedFrom } = await import('../../../test/catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return { fetchCatalogue, fetchCataloguePage: pagedFrom(fetchCatalogue),
    fetchCatalogueFacets: facetsFrom(fetchCatalogue), placeOrder: vi.fn() };
});

const CEMENT = {
  id: 'uuid-cement', offerId: 'offer-cement', skuCode: 'mat-101', sellerId: 'seller-a', sellerName: 'Hubballi Traders',
  name: 'UltraTech Cement', category: 'cement', categoryName: 'Cement', brand: 'ultratech', brandName: 'UltraTech',
  specification: '50kg', pricePaise: 38000, mrpPaise: 42000, unit: 'bag', gstRateBp: 2800,
  inStock: true, minOrderQty: 1, isQrVerified: false, ratingCount: 0,
  // From the server, with GST: ₹380 + 28% is ₹486.40.
  priceRange: { lowPaise: 46000, highPaise: 51000 },
};

async function renderAt(url: string) {
  const { fetchCatalogue } = await import('../../../shared/api/orders.api');
  vi.mocked(fetchCatalogue).mockResolvedValue([CEMENT] as never);
  render(<MemoryRouter initialEntries={[url]}><MaterialsPage /></MemoryRouter>);
}

describe('Materials storefront', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('shows the storefront sections on a bare /materials', async () => {
    await renderAt('/materials');

    expect(await screen.findByTestId('storefront-hero')).toBeInTheDocument();
    expect(screen.getByTestId('bulk-strip')).toBeInTheDocument();
    expect(screen.getByTestId('brand-grid')).toBeInTheDocument();
    expect(screen.getByTestId('how-it-works')).toBeInTheDocument();
    expect(screen.getByTestId('why-buy-here')).toBeInTheDocument();
    expect(screen.getByTestId('seller-band')).toBeInTheDocument();
    // The filter panel belongs to the listing, not the storefront.
    expect(screen.queryByLabelText(/In stock only/i)).not.toBeInTheDocument();
  });

  it('features real products from the catalogue, each linking to its page', async () => {
    await renderAt('/materials');

    const featured = await screen.findByTestId('featured-products');
    const card = await within(featured).findByRole('link', { name: /UltraTech Cement/i });
    expect(card).toHaveAttribute('href', '/materials/mat-101');
  });

  it('shows the featured products as ranges with GST, never an exact price', async () => {
    await renderAt('/materials');
    const featured = await screen.findByTestId('featured-products');
    expect((await within(featured).findAllByText('₹460 – ₹510')).length).toBeGreaterThan(0);
    expect(within(featured).getByText(/incl\. GST/)).toBeInTheDocument();
    expect(within(featured).queryByText('₹380')).toBeNull();
    expect(within(featured).queryByText('₹486.40')).toBeNull();
    // The old promise, "GST shown per item", was not true of any card.
    expect(screen.queryByText('GST shown per item')).toBeNull();
    expect(screen.getByText('Prices include GST')).toBeInTheDocument();
  });

  it('a brand tile opens the listing filtered to that brand', async () => {
    await renderAt('/materials');

    const tile = within(await screen.findByTestId('brand-grid')).getByRole('link', { name: /UltraTech/i });
    expect(tile).toHaveAttribute('href', '/materials?brand=ultratech');
  });

  it('gives the banner buttons and the layout switch a 44 px tap target', async () => {
    await renderAt('/materials');
    for (const name of ['Previous offer', 'Next offer', 'Show offer 1 of 3']) {
      expect(await screen.findByRole('button', { name })).toHaveClass('h-11');
    }
  });

  it('gives the sort menu and layout switch a 44 px tap target', async () => {
    await renderAt('/materials?view=all');
    expect(await screen.findByLabelText('Sort by:')).toHaveClass('min-h-11');
    expect(screen.getByRole('button', { name: 'Show as list' })).toHaveClass('h-11', 'w-11');
  });

  it('turns into the listing once a filter is in the URL', async () => {
    await renderAt('/materials?category=cement');

    expect(screen.queryByTestId('storefront-hero')).not.toBeInTheDocument();
    expect(screen.queryByTestId('brand-grid')).not.toBeInTheDocument();
  });

  it('"View all products" leads to the full listing', async () => {
    await renderAt('/materials');

    const link = within(await screen.findByTestId('featured-products')).getByRole('link', { name: /View all products/i });
    expect(link).toHaveAttribute('href', '/materials?view=all');
  });

  it('has no sample sections: no new arrivals, buying guides or app banner', async () => {
    await renderAt('/materials');

    const featured = await screen.findByTestId('featured-products');
    await within(featured).findByRole('link', { name: /UltraTech Cement/i });
    expect(screen.getByTestId('seller-band')).toBeInTheDocument();
    for (const id of ['new-arrivals', 'buying-guides', 'app-band', 'sample-badge']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
  });
});
