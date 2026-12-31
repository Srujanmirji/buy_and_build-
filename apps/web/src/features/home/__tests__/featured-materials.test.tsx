import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { Sku } from '@buybuild/contracts/types';
import { FeaturedDiscovery } from '../components/FeaturedDiscovery';
import { fetchCataloguePage } from '../../../shared/api/orders.api';
import { searchListings } from '../../../shared/api/listings-search.api';

// Materials take enquiries here, as at launch: ordering is off.
vi.mock('../../../shared/lib/materials-ordering', () => ({ MATERIALS_ORDERING: false }));
vi.mock('../../../shared/api/orders.api', () => ({ fetchCataloguePage: vi.fn() }));
vi.mock('../../../shared/api/listings-search.api', () => ({ searchListings: vi.fn() }));

const CEMENT = {
  id: '22222222-2222-4222-8222-222222222222',
  offerId: 'offer-cement',
  skuCode: 'mat-101',
  name: 'Structural cement',
  category: 'cement',
  categoryName: 'Cement',
  brand: 'local-cement',
  brandName: 'Local Cement',
  specification: '50kg bag',
  pricePaise: 38000,
  priceRange: { lowPaise: 44000, highPaise: 47000 },
  unit: 'bag',
  gstRateBp: 1800,
  inStock: false,
  minOrderQty: 5,
  isQrVerified: false,
  ratingCount: 0,
  imageUrl: null,
} satisfies Sku;

const shelf = (items: Sku[]) => ({ items, total: items.length, cardTotal: items.length });
const renderDiscovery = () =>
  render(
    <MemoryRouter>
      <FeaturedDiscovery />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(searchListings).mockResolvedValue({ items: [], total: 0 });
});

describe('featured building materials while buyers can only enquire', () => {
  it('shows products to enquire about when none is in stock, and says nothing about stock', async () => {
    vi.mocked(fetchCataloguePage).mockImplementation(async ({ inStock }) =>
      shelf(inStock ? [] : [CEMENT]),
    );
    renderDiscovery();

    const section = screen.getByRole('region', { name: 'Featured Building Materials' });
    expect(
      await within(section).findByRole('heading', { name: 'Structural cement' }),
    ).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'Enquire now' })).toHaveAttribute(
      'href',
      '/materials/mat-101',
    );
    expect(section).not.toHaveTextContent(/stock|on the way/i);
  });

  it('asks only for products in stock when there are some', async () => {
    vi.mocked(fetchCataloguePage).mockResolvedValue(shelf([{ ...CEMENT, inStock: true }]));
    renderDiscovery();

    expect(await screen.findByRole('heading', { name: 'Structural cement' })).toBeInTheDocument();
    expect(fetchCataloguePage).toHaveBeenCalledTimes(1);
  });

  it('leaves the section out when nobody here sells anything', async () => {
    vi.mocked(fetchCataloguePage).mockResolvedValue(
      shelf([{ ...CEMENT, offerId: null, pricePaise: null }]),
    );
    renderDiscovery();

    await waitFor(() =>
      expect(
        screen.queryByRole('region', { name: 'Featured Building Materials' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(/materials are on the way/)).not.toBeInTheDocument();
  });
});
