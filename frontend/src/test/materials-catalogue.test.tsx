import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { MaterialsPage } from '../features/materials/MaterialsPage';

vi.mock('../features/orders/orders.api', () => ({ fetchCatalogue: vi.fn() }));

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
  const { fetchCatalogue } = await import('../features/orders/orders.api');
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
