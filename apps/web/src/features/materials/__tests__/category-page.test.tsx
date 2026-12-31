import { existsSync } from 'node:fs';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { loader, MaterialCategoryPage, meta } from '../routes/MaterialCategoryPage';
import { loader as sellerLoader, meta as sellerMeta } from '../routes/SellerShopPage';
import { MaterialsPage } from '../routes/MaterialsPage';
import { MATERIAL_CATEGORIES } from '../categories';
import { fetchCatalogueFacets, fetchCataloguePage } from '../../../shared/api/orders.api';
import { ApiError } from '../../../shared/api/problem';

vi.mock('../../../shared/api/orders.api', () => ({
  fetchCatalogue: vi.fn(),
  fetchCataloguePage: vi.fn(),
  fetchCatalogueFacets: vi.fn(),
}));

const sku = (skuCode: string, brand: string, brandName: string) => ({
  id: `uuid-${skuCode}`,
  offerId: `offer-${skuCode}`,
  skuCode,
  name: `${brandName} cement`,
  category: 'cement',
  categoryName: 'Cement & binders',
  brand,
  brandName,
  specification: '50kg bag',
  pricePaise: 38000,
  mrpPaise: 42000,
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

function renderCategory(slug: string) {
  return render(
    <MemoryRouter initialEntries={[`/materials/category/${slug}`]}>
      <Routes>
        <Route path="/materials/category/:categorySlug" element={<MaterialCategoryPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(fetchCataloguePage).mockReset();
  vi.mocked(fetchCatalogueFacets)
    .mockReset()
    .mockResolvedValue({ categories: [], brands: [], sellers: [] });
});

describe('Material category page', () => {
  test('shows the category, the count its shelf will show and a tile for every brand in it', async () => {
    // One product comes back, but the brands are those of the whole category.
    vi.mocked(fetchCataloguePage).mockResolvedValue({
      items: [sku('mat-102', 'acc', 'ACC')] as never,
      total: 140,
      cardTotal: 138,
    });
    vi.mocked(fetchCatalogueFacets).mockResolvedValue({
      categories: [],
      brands: [
        { slug: 'unbranded', name: 'Unbranded', count: 9 },
        { slug: 'acc', name: 'ACC', count: 1 },
        { slug: 'ultratech', name: 'UltraTech', count: 3 },
      ],
      sellers: [],
    });
    renderCategory('cement');

    expect(await screen.findByRole('heading', { level: 1, name: 'Cement' })).toBeInTheDocument();
    expect(
      await screen.findByText(/138 products\. Open one to see whether anyone sells it in \d{6}/),
    ).toBeInTheDocument();
    expect(vi.mocked(fetchCatalogueFacets)).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'cement' }),
    );

    const tiles = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.includes('&brand='));
    expect(tiles.map((tile) => tile.textContent)).toEqual([
      'UltraTech3 products',
      'ACC1 product',
      'Unbranded9 products',
    ]);
    expect(tiles[0]).toHaveAttribute('href', '/materials?category=cement&brand=ultratech');
    expect(screen.getByRole('link', { name: /View all 138 products/ })).toHaveAttribute(
      'href',
      '/materials?category=cement',
    );
  });

  test('says so when the brands cannot be loaded, rather than leaving them out', async () => {
    vi.mocked(fetchCataloguePage).mockResolvedValue({ items: [], total: 5, cardTotal: 5 });
    vi.mocked(fetchCatalogueFacets).mockRejectedValue(new Error('Could not load the filters.'));
    renderCategory('cement');

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the filters.');
  });

  test('says so, with a way back, when the category has nothing yet', async () => {
    vi.mocked(fetchCataloguePage).mockResolvedValue({ items: [], total: 0, cardTotal: 0 });
    renderCategory('tiles');

    expect(await screen.findByText('Nothing in this category yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to all materials' })).toHaveAttribute(
      'href',
      '/materials',
    );
    expect(screen.queryByRole('link', { name: /View all/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Open one to see/)).not.toBeInTheDocument();
  });

  test('shows the failure and offers another try', async () => {
    vi.mocked(fetchCataloguePage).mockRejectedValueOnce(new Error('The server fell over.'));
    renderCategory('cement');

    expect(await screen.findByRole('alert')).toHaveTextContent('The server fell over.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  test('a category the page has no card for still opens, under its own name', async () => {
    vi.mocked(fetchCataloguePage).mockResolvedValue({ items: [], total: 0, cardTotal: 0 });
    renderCategory('garden_tools');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Garden tools' }),
    ).toBeInTheDocument();
  });
});

describe('Materials home cards', () => {
  test('each card opens the list of its products, with the filters beside it', async () => {
    vi.mocked(fetchCataloguePage).mockResolvedValue({ items: [], total: 0, cardTotal: 0 });
    render(
      <MemoryRouter initialEntries={['/materials']}>
        <MaterialsPage />
      </MemoryRouter>,
    );

    const card = await screen.findByRole('link', { name: /Cement: shop now/ });
    expect(card).toHaveAttribute('href', '/materials?category=cement');
  });

  test('every card shows its photo, and a drawing if that will not load', async () => {
    vi.mocked(fetchCataloguePage).mockResolvedValue({ items: [], total: 0, cardTotal: 0 });
    render(
      <MemoryRouter initialEntries={['/materials']}>
        <MaterialsPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Show all/ }));
    const cards = screen.getAllByRole('link', { name: /: shop now$/ });
    expect(cards).toHaveLength(MATERIAL_CATEGORIES.length);
    for (const { photo } of MATERIAL_CATEGORIES) expect(existsSync(`public${photo}`), photo).toBe(true);
    expect(cards.map((card) => card.querySelector('img')?.getAttribute('src'))).toEqual(MATERIAL_CATEGORIES.map(({ photo }) => photo));

    fireEvent.error(cards[0]!.querySelector('img')!);
    expect(cards[0]!.querySelector('img')).toBeNull();
    expect(cards[0]!.querySelector('[data-testid="material-art"]')).not.toBeNull();
  });

  test('inside a category the big cards give way to the sidebar list', async () => {
    vi.mocked(fetchCataloguePage).mockResolvedValue({ items: [], total: 0, cardTotal: 0 });
    render(
      <MemoryRouter initialEntries={['/materials?category=cement']}>
        <MaterialsPage />
      </MemoryRouter>,
    );

    await screen.findByTestId('material-filters');
    expect(screen.queryByTestId('category-grid')).toBeNull();
  });
});

describe('a category’s address on the server', () => {
  const load = (categorySlug: string) =>
    loader({ params: { categorySlug }, request: new Request('https://buynbuild.app/') } as never);
  const tagsFor = (data: unknown, categorySlug: string) =>
    meta({ data, params: { categorySlug } } as never) as {
      title?: string;
      name?: string;
      content?: string;
    }[];

  test('names the category in the title and description, without asking the catalogue', async () => {
    const tags = tagsFor(await load('cement'), 'cement');
    expect(fetchCataloguePage).not.toHaveBeenCalled();
    expect(tags[0]?.title).toBe('Cement — Buy N Build Materials');
    expect(tags.find((tag) => tag.name === 'description')?.content).toMatch(/white cement/);
  });

  test('a category an admin added is found by its products', async () => {
    vi.mocked(fetchCataloguePage).mockResolvedValue({
      items: [
        { ...sku('mat-900', 'acme', 'Acme'), category: 'solar', categoryName: 'Solar & Batteries' },
      ] as never,
      total: 1,
      cardTotal: 1,
    });
    expect(tagsFor(await load('solar'), 'solar')[0]?.title).toBe(
      'Solar & Batteries — Buy N Build Materials',
    );
  });

  test('an unknown one is a 404', async () => {
    vi.mocked(fetchCataloguePage).mockResolvedValue({ items: [], total: 0, cardTotal: 0 });
    await expect(load('nope')).rejects.toMatchObject({ init: { status: 404 } });
    expect(tagsFor(undefined, 'nope')[0]?.title).toBe('Category not found — Buy N Build');
  });

  test('one the catalogue refuses as no category at all is a 404 too', async () => {
    vi.mocked(fetchCataloguePage).mockRejectedValue(
      new ApiError(400, 'category is not a category.', 'INVALID_FILTER'),
    );
    await expect(load('doors-windows')).rejects.toMatchObject({ init: { status: 404 } });
  });

  test('the catalogue being down is not a missing category', async () => {
    vi.mocked(fetchCataloguePage).mockRejectedValue(new ApiError(503, 'Try again soon.'));
    await expect(load('solar')).rejects.toMatchObject({ init: { status: 503 } });
  });
});

test('a seller’s page stays out of search engines: what it says depends on the visitor’s pincode', () => {
  expect(sellerMeta({} as never)).toContainEqual({ name: 'robots', content: 'noindex, follow' });
});

describe('a seller’s address on the server', () => {
  const load = () =>
    sellerLoader({
      params: { sellerId: 'nope' },
      request: new Request('https://buynbuild.app/'),
    } as never);
  const answer = (status: number, code: string) =>
    vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        Response.json({ type: 'about:blank', title: 'No', status, code }, { status }),
      );

  test('a shop that does not exist is a 404', async () => {
    answer(404, 'SELLER_NOT_FOUND');
    await expect(load()).rejects.toMatchObject({ init: { status: 404 } });
  });

  test('one that serves another place still opens', async () => {
    answer(404, 'SELLER_NOT_HERE');
    await expect(load()).resolves.toBeNull();
  });

  test('the service being down is not a missing shop', async () => {
    answer(503, 'UNAVAILABLE');
    await expect(load()).rejects.toMatchObject({ init: { status: 503 } });
  });
});
