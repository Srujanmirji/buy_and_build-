import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { MaterialProductDetailPage } from '../routes/MaterialProductDetailPage';

/**
 * The grid has read the catalogue since materials went server-side; this page
 * kept a hard-coded copy, so a repriced product showed one number on the shelf
 * and another on its own page — with checkout billing a third.
 */
vi.mock('../../../shared/api/orders.api', async () => {
  const { pagedFrom } = await import('../../../test/catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return {
    fetchCatalogue,
    fetchCataloguePage: pagedFrom(fetchCatalogue),
  };
});

const sku = (skuCode: string, name: string, pricePaise: number) => ({
  id: `uuid-${skuCode}`, skuCode, name, category: 'cement' as const, brand: 'UltraTech',
  specification: '50kg bag', pricePaise, mrpPaise: pricePaise + 4000, unit: 'bag',
  gstRateBp: 2800, inStock: true, minOrderQty: 5, imageUrl: null, badge: null,
  deliveryTime: null, isQrVerified: true, ratingCount: 10, averageRating: 4.8,
});

function renderAt(code: string) {
  return render(
    <MemoryRouter initialEntries={[`/materials/${code}`]}>
      <Routes>
        <Route path="/materials/:productId" element={<MaterialProductDetailPage />} />
        <Route path="/materials" element={<p>the materials list</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Product detail page', () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the catalogue's price, which is the one checkout bills", async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([sku('mat-101', 'UltraTech Cement', 47500)] as never);

    renderAt('mat-101');

    // The name appears in the heading and the breadcrumb.
    expect((await screen.findAllByText('UltraTech Cement')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/₹475/)[0]).toBeInTheDocument();
  });

  it('waits for the catalogue instead of bouncing straight back to the list', async () => {
    // Redirecting during the fetch would throw out anyone following a link.
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockReturnValue(new Promise(() => {}));

    renderAt('mat-101');

    expect(screen.getByRole('status')).toHaveTextContent(/Loading product/i);
    expect(screen.queryByText('the materials list')).not.toBeInTheDocument();
  });

  it('says the product failed to load and tries again, instead of bouncing to the list', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue)
      .mockRejectedValueOnce(new Error('Could not load the materials catalogue.'))
      .mockResolvedValue([sku('mat-101', 'UltraTech Cement', 38000)] as never);
    const user = userEvent.setup();

    renderAt('mat-101');

    expect(await screen.findByRole('alert')).toHaveTextContent('We could not load this product');
    expect(screen.queryByText('the materials list')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'UltraTech Cement' })).toBeInTheDocument();
  });

  it('sends an unknown product back to the list', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([sku('mat-101', 'UltraTech Cement', 38000)] as never);

    renderAt('mat-does-not-exist');

    expect(await screen.findByText('the materials list')).toBeInTheDocument();
  });
});
