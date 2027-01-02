import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { MaterialProductDetailPage } from '../routes/MaterialProductDetailPage';
import CheckoutRoute from '../routes/CheckoutPage';
import { clearSession } from '../../../shared/stores/session.store';
import { signInAsAdmin, signInAsBuyer } from '../../../test/sessionTestUtils';

/**
 * Before launch the cart is hidden, but the first real Cashfree payment has
 * to be made on the live site by someone. The server lets admins order while
 * ordering is closed; the website shows them the cart and checkout to do it.
 * Buyers still see enquiries only.
 */
vi.mock('../../../shared/lib/materials-ordering', () => ({ MATERIALS_ORDERING: false }));

// The server saying ordering is closed, which is what this page acts on.
vi.mock('../../../shared/api/api-origin', async (original) => ({
  ...(await original<typeof import('../../../shared/api/api-origin')>()),
  apiFetch: vi.fn(async () => Response.json({ isOpen: false })),
}));

vi.mock('../../../shared/api/orders.api', async () => {
  const { facetsFrom, pagedFrom } = await import('../../../test/catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return {
    fetchCatalogue,
    fetchCataloguePage: pagedFrom(fetchCatalogue),
    fetchCatalogueFacets: facetsFrom(fetchCatalogue),
  };
});

const CEMENT = {
  id: 'uuid-mat-101',
  skuCode: 'mat-101',
  name: 'OPC 53',
  category: 'cement' as const,
  brand: 'UltraTech',
  specification: '50kg bag',
  pricePaise: 40000,
  mrpPaise: 44000,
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
};

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/materials/:productId" element={<MaterialProductDetailPage />} />
        <Route path="/checkout" element={<CheckoutRoute />} />
        <Route path="/materials" element={<p>the materials list</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ordering before launch', () => {
  beforeEach(async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([CEMENT] as never);
  });
  afterEach(() => clearSession());

  it('shows a buyer no cart on a product', async () => {
    signInAsBuyer();
    renderAt('/materials/mat-101');

    expect(await screen.findByRole('heading', { name: 'OPC 53' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add to Order/ })).not.toBeInTheDocument();
  });

  it('shows an admin the cart on a product', async () => {
    signInAsAdmin();
    renderAt('/materials/mat-101');

    expect(await screen.findByRole('button', { name: /Add to Order/ })).toBeInTheDocument();
  });

  it('sends a buyer from checkout back to the materials', async () => {
    signInAsBuyer();
    renderAt('/checkout');

    expect(await screen.findByText('the materials list')).toBeInTheDocument();
  });

  it('lets an admin into checkout', async () => {
    signInAsAdmin();
    renderAt('/checkout');

    expect(screen.queryByText('the materials list')).not.toBeInTheDocument();
  });
});
