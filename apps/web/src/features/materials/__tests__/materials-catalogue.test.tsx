import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import userEvent from '@testing-library/user-event';
import { MaterialsPage } from '../routes/MaterialsPage';

vi.mock('../../../shared/api/orders.api', async () => {
  const { pagedFrom } = await import('../../../test/catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return {
    fetchCatalogue,
    fetchCataloguePage: pagedFrom(fetchCatalogue),
  };
});

const sku = (skuCode: string, name: string, pricePaise: number) => ({
  id: `uuid-${skuCode}`,
  offerId: `offer-${skuCode}`,
  skuCode,
  name,
  category: 'cement' as const,
  categoryName: 'Cement & binders',
  brand: 'UltraTech',
  brandName: 'UltraTech',
  specification: '50kg bag',
  pricePaise,
  mrpPaise: pricePaise + 4000,
  unit: 'bag',
  gstRateBp: 2800,
  inStock: true,
  minOrderQty: 5,
  imageUrl: null,
  badge: null,
  deliveryTime: null,
  isQrVerified: true,
  ratingCount: 10,
  averageRating: 4.8,
});

const CATALOGUE = [
  sku('mat-101', 'UltraTech Super Cement (OPC 53 Grade)', 38000),
  sku('mat-102', 'ACC Gold Water Shield Cement (50kg)', 41000),
  sku('mat-104', 'CenturyPly Club Prime BWP Plywood (19mm)', 125000),
];

beforeEach(async () => {
  const { fetchCatalogue } = await import('../../../shared/api/orders.api');
  vi.mocked(fetchCatalogue).mockResolvedValue(CATALOGUE);
});

describe('Materials catalogue', () => {
  test('4. Every product the server returned is on the page', async () => {
    render(
      <MemoryRouter initialEntries={['/materials']}>
        <MaterialsPage />
      </MemoryRouter>,
    );

    // Every product the server returned is still on the page, in its order.
    expect(await screen.findByText(/UltraTech Super Cement/i)).toBeInTheDocument();
    expect(screen.getByText(/ACC Gold Water Shield Cement/i)).toBeInTheDocument();
    expect(screen.getByText(/CenturyPly Club Prime BWP Plywood/i)).toBeInTheDocument();
  });

  test('10. No third-party tracking request is executed', async () => {
    // The page reads our own catalogue endpoint now — that is the point of it.
    // What must not appear is a request to anyone else.
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(
      <MemoryRouter initialEntries={['/materials']}>
        <MaterialsPage />
      </MemoryRouter>,
    );
    await screen.findByText(/UltraTech Super Cement/i);

    const external = fetchSpy.mock.calls
      .map(([input]) => String(input))
      .filter((url) => /^https?:\/\//.test(url));

    expect(external).toEqual([]);
    fetchSpy.mockRestore();
  });
});

describe('Materials shelf, paged and filtered on the server', () => {
  test('filters in the URL become the query the server is asked', async () => {
    const { fetchCataloguePage } = await import('../../../shared/api/orders.api');
    render(
      <MemoryRouter initialEntries={['/materials?search=cement&category=cement&brand=ultratech,acc&inStock=true&sort=price_asc']}>
        <MaterialsPage />
      </MemoryRouter>,
    );

    await screen.findByText(/UltraTech Super Cement/i);
    expect(vi.mocked(fetchCataloguePage)).toHaveBeenLastCalledWith(
      expect.objectContaining({
        q: 'cement',
        category: 'cement',
        brands: ['ultratech', 'acc'],
        inStock: true,
        sort: 'price_asc',
        limit: 24,
        offset: 0,
      }),
    );
    // A brand is a pill that reads as pressed, and its chip sits above the results.
    expect(screen.getByRole('button', { name: 'UltraTech', pressed: true })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove filter UltraTech' })).toBeInTheDocument();
  });

  test('"Show more" asks for the next products and adds them below', async () => {
    const user = userEvent.setup();
    const { fetchCataloguePage } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCataloguePage)
      .mockResolvedValueOnce({ items: CATALOGUE.slice(0, 2), total: 3, cardTotal: 3 })
      .mockResolvedValueOnce({ items: CATALOGUE.slice(2), total: 3, cardTotal: 3 });
    render(
      <MemoryRouter initialEntries={['/materials?view=all']}>
        <MaterialsPage />
      </MemoryRouter>,
    );

    await screen.findByText(/ACC Gold Water Shield Cement/i);
    expect(screen.queryByText(/CenturyPly Club Prime/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Showing 2 of 3 products/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show more' }));

    expect(await screen.findByText(/CenturyPly Club Prime/i)).toBeInTheDocument();
    expect(vi.mocked(fetchCataloguePage)).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 2 }));
    expect(screen.queryByRole('button', { name: /more/ })).not.toBeInTheDocument();
  });

  test('sizes of one product are one card, and the count says so', async () => {
    const { fetchCataloguePage } = await import('../../../shared/api/orders.api');
    const group = { id: 'g-tmt', name: 'JSW Neosteel TMT', optionCount: 2, priceRange: { lowPaise: 9600, highPaise: 11500 } };
    vi.mocked(fetchCataloguePage).mockResolvedValueOnce({
      items: [
        CATALOGUE[0]!,
        { ...CATALOGUE[1]!, id: 'tmt-8', skuCode: 'tmt-8', name: 'JSW TMT 8mm', group },
        { ...CATALOGUE[1]!, id: 'tmt-12', skuCode: 'tmt-12', name: 'JSW TMT 12mm', group },
      ],
      total: 3,
      cardTotal: 2,
    });
    render(
      <MemoryRouter initialEntries={['/materials?view=all']}>
        <MaterialsPage />
      </MemoryRouter>,
    );

    const row = (await screen.findByText('JSW Neosteel TMT')).closest('[data-testid="product-row"]') as HTMLElement;
    expect(row).toHaveTextContent('+1 more');
    expect(row).toHaveTextContent('₹96 – ₹115');
    expect(screen.getAllByTestId('product-row')).toHaveLength(2);
    expect(screen.getByText(/Showing 2 of 2 products/)).toBeInTheDocument();
  });
});
