import { describe, test, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import userEvent from '@testing-library/user-event';
import { MaterialFilters } from '../components/MaterialFilters';
import { MaterialsPage } from '../routes/MaterialsPage';

vi.mock('../../../shared/api/orders.api', async () => {
  const { facetsFrom, pagedFrom } = await import('../../../test/catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return {
    fetchCatalogue,
    fetchCataloguePage: pagedFrom(fetchCatalogue),
    fetchCatalogueFacets: facetsFrom(fetchCatalogue),
  };
});

const sku = (skuCode: string, name: string, pricePaise: number) => ({
  id: `uuid-${skuCode}`,
  offerId: `offer-${skuCode}`,
  skuCode,
  name,
  category: 'cement' as const,
  categoryName: 'Cement & binders',
  brand: 'ultratech',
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
        limit: 100,
        offset: 0,
      }), undefined, expect.any(AbortSignal)
    );
    // A brand is a ticked box in the list, and its chip sits above the results.
    expect(await screen.findByRole('checkbox', { name: /UltraTech/ })).toBeChecked();
    expect(screen.getByRole('button', { name: /Remove filter UltraTech/ })).toBeInTheDocument();
  });

  test('ticking a filter keeps the buyer where they are, and a search opens at the top', async () => {
    const router = createMemoryRouter([{ path: '/materials', element: <MaterialsPage /> }], {
      initialEntries: ['/materials?category=cement'],
    });
    render(<RouterProvider router={router} />);

    await userEvent.click(await screen.findByRole('checkbox', { name: /UltraTech/ }));
    expect(router.state.location.search).toContain('brand=ultratech');
    expect(router.state.preventScrollReset).toBe(true);

    fireEvent.change(screen.getByPlaceholderText(/^Search Cement/), { target: { value: 'opc' } });
    expect(router.state.location.search).toContain('search=opc');
    expect(router.state.preventScrollReset).toBe(false);
  });

  test('"Show more" asks for the next products and adds them below', async () => {
    const user = userEvent.setup();
    const { fetchCataloguePage } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCataloguePage)
      .mockResolvedValueOnce({ items: CATALOGUE.slice(0, 2), total: 3, cardTotal: 3 })
      .mockResolvedValueOnce({ items: CATALOGUE.slice(2), total: 3, cardTotal: 3 });
    render(
      <MemoryRouter initialEntries={['/materials?view=all&layout=list']}>
        <MaterialsPage />
      </MemoryRouter>,
    );

    await screen.findByText(/ACC Gold Water Shield Cement/i);
    expect(screen.queryByText(/CenturyPly Club Prime/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Showing 1–2 of 3 results/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show more' }));

    expect(await screen.findByText(/CenturyPly Club Prime/i)).toBeInTheDocument();
    expect(vi.mocked(fetchCataloguePage)).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 2 }), undefined, expect.any(AbortSignal));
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
      <MemoryRouter initialEntries={['/materials?view=all&layout=list']}>
        <MaterialsPage />
      </MemoryRouter>,
    );

    const row = (await screen.findByText('JSW Neosteel TMT')).closest('[data-testid="product-row"]') as HTMLElement;
    expect(row).toHaveTextContent('+1 more');
    expect(row).toHaveTextContent('₹96 – ₹115');
    expect(screen.getAllByTestId('product-row')).toHaveLength(2);
    expect(screen.getByText(/Showing 1–2 of 2 results/)).toBeInTheDocument();
  });
});

describe('the shelf laid out as GoBuildMart does', () => {
  const shelfAt = (url: string) =>
    render(
      <MemoryRouter initialEntries={[url]}>
        <MaterialsPage />
      </MemoryRouter>,
    );

  test('a category reads as its own page: breadcrumb, its name, and grid cards by default', async () => {
    shelfAt('/materials?category=cement');

    expect(await screen.findAllByTestId('product-card')).toHaveLength(3);
    expect(screen.queryByTestId('product-row')).toBeNull();
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    expect(crumbs).toHaveTextContent('Cement & binders');
    expect(screen.getByTestId('shelf-heading')).toHaveTextContent('Cement & binders');
    expect(screen.getByText(/Showing 1–3 of 3 results/)).toBeInTheDocument();
    // No seller has priced these here, so a card offers the page rather than an enquiry.
    expect(within(screen.getAllByTestId('product-card')[0]!).getByRole('link', { name: 'View' })).toBeInTheDocument();
  });

  test('the list button switches to rows, and back', async () => {
    shelfAt('/materials?view=all');
    await screen.findAllByTestId('product-card');

    fireEvent.click(screen.getByRole('button', { name: 'Show as list' }));
    expect(await screen.findAllByTestId('product-row')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Show as list' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Show as grid' }));
    expect(await screen.findAllByTestId('product-card')).toHaveLength(3);
  });

  test('categories and brands are listed with their counts; ticking one asks the server', async () => {
    const { fetchCataloguePage } = await import('../../../shared/api/orders.api');
    shelfAt('/materials?view=all');

    const filters = await screen.findByTestId('material-filters');
    const cement = await within(filters).findByRole('checkbox', { name: /Cement & binders/ });
    expect(cement).not.toBeChecked();
    expect(cement.closest('label')).toHaveTextContent('Cement & binders (3)');
    fireEvent.click(within(filters).getByRole('checkbox', { name: /ultratech|UltraTech/ }));

    await vi.waitFor(() =>
      expect(vi.mocked(fetchCataloguePage)).toHaveBeenLastCalledWith(expect.objectContaining({ brands: ['ultratech'] }), undefined, expect.any(AbortSignal)),
    );
    // The brand list can be searched.
    fireEvent.change(within(filters).getByRole('searchbox', { name: 'Search brands' }), { target: { value: 'zzz' } });
    expect(within(filters).getByText('No brand matches "zzz".')).toBeInTheDocument();
  });

  test('the sellers who serve here are a filter: ticking one asks the server and shows a chip', async () => {
    const { fetchCatalogue, fetchCataloguePage } = await import('../../../shared/api/orders.api');
    const HUBLI = '11111111-1111-4111-8111-111111111111';
    vi.mocked(fetchCatalogue).mockResolvedValue([
      { ...CATALOGUE[0]!, sellerId: HUBLI, sellerName: 'Hubli Building Mart' },
      { ...CATALOGUE[1]!, sellerId: HUBLI, sellerName: 'Hubli Building Mart' },
    ]);
    shelfAt('/materials?category=cement');

    const sellersBox = await screen.findByTestId('seller-filter');
    const hubli = await within(sellersBox).findByRole('checkbox', { name: /Hubli Building Mart/ });
    expect(hubli.closest('label')).toHaveTextContent('Hubli Building Mart (2)');
    fireEvent.click(hubli);

    await vi.waitFor(() =>
      expect(vi.mocked(fetchCataloguePage)).toHaveBeenLastCalledWith(expect.objectContaining({ sellers: [HUBLI] }), undefined, expect.any(AbortSignal)),
    );
    expect(await screen.findByRole('button', { name: 'Remove filter Hubli Building Mart' })).toBeInTheDocument();
  });

  test('says why the seller list is empty: no match for a search, or nobody serving the pincode', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([]);
    const { unmount } = shelfAt('/materials?search=zzz');
    expect(await screen.findByText('No seller near 580020 has a match.')).toBeInTheDocument();
    expect(screen.queryByText(/No sellers serve/)).not.toBeInTheDocument();
    unmount();

    shelfAt('/materials?view=all');
    expect(await screen.findByText('No sellers serve 580020 yet.')).toBeInTheDocument();
  });

  test('asks for a place before it says anything about sellers', () => {
    const none = vi.fn();
    render(
      <MaterialFilters
        facets={{ categories: [], brands: [], sellers: [] }}
        facetsQuery={{}}
        facetsError=""
        onRetryFacets={none}
        categorySlug=""
        selectedSubcategories={[]}
        selectedBrands={[]}
        selectedSellers={[]}
        inStockOnly={false}
        minPrice=""
        maxPrice=""
        allBrands={false}
        onAllBrandsChange={none}
        onCategoryChange={none}
        onSubcategoriesChange={none}
        onBrandsChange={none}
        onSellersChange={none}
        onInStockChange={none}
        onPriceChange={none}
      />,
    );
    expect(screen.getByText('Choose your place in the header to see its sellers.')).toBeInTheDocument();
  });

  test('inside a category the results come straight after the header, with no banner', async () => {
    shelfAt('/materials?category=cement');
    await screen.findByTestId('material-filters');
    expect(screen.queryByText('Building materials from sellers near you')).toBeNull();
  });

  test('a price range is sent in paise with GST, shown as a chip, and the min may not pass the max', async () => {
    const { fetchCataloguePage } = await import('../../../shared/api/orders.api');
    shelfAt('/materials?view=all');
    await screen.findAllByTestId('product-card');

    const min = screen.getByRole('textbox', { name: 'Minimum price in rupees' });
    const max = screen.getByRole('textbox', { name: 'Maximum price in rupees' });
    // The hints in the boxes are the theme's darker grey, not the browser's pale one.
    for (const box of [min, max, screen.getByRole('searchbox', { name: 'Search brands' })]) {
      expect(box).toHaveClass('placeholder:text-slate-600');
    }
    fireEvent.change(min, { target: { value: '500' } });
    fireEvent.change(max, { target: { value: '100' } });
    expect(screen.getByText('The minimum is above the maximum.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Apply' })).toHaveAccessibleDescription(/minimum/i);

    fireEvent.change(max, { target: { value: '1000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await vi.waitFor(() =>
      expect(vi.mocked(fetchCataloguePage)).toHaveBeenLastCalledWith(
        expect.objectContaining({ minPricePaise: 50000, maxPricePaise: 100000 }), undefined, expect.any(AbortSignal)
      ),
    );
    expect(screen.getByRole('button', { name: /Remove filter ₹500 – ₹1,000/ })).toBeInTheDocument();
  });

  test("turning off \"only this category's brands\" asks for every category's brands", async () => {
    const { fetchCatalogueFacets } = await import('../../../shared/api/orders.api');
    shelfAt('/materials?category=cement');
    const toggle = await screen.findByRole('switch', { name: "Only this category's brands" });
    expect(toggle).toBeChecked();

    fireEvent.click(toggle);

    await vi.waitFor(() =>
      expect(vi.mocked(fetchCatalogueFacets)).toHaveBeenLastCalledWith(
        expect.objectContaining({ category: 'cement' }),
        { allBrands: true, signal: expect.any(AbortSignal) },
      ),
    );
  });

  test('a category opens to its sub-categories; ticking one narrows the shelf and names it', async () => {
    const { fetchCatalogue, fetchCataloguePage } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([
      { ...CATALOGUE[0]!, subcategory: 'opc', subcategoryName: 'Ordinary Portland Cement (OPC)' },
      { ...CATALOGUE[1]!, subcategory: 'ppc', subcategoryName: 'Portland Pozzolana Cement (PPC)' },
      CATALOGUE[2]!,
    ]);
    shelfAt('/materials?category=cement');

    // The chosen category is open already, its sub-categories with counts.
    const subs = await screen.findByTestId('subcategories-cement');
    const opc = within(subs).getByRole('checkbox', { name: /Ordinary Portland Cement/ });
    expect(opc.closest('label')).toHaveTextContent('(1)');
    fireEvent.click(opc);

    await vi.waitFor(() =>
      expect(vi.mocked(fetchCataloguePage)).toHaveBeenLastCalledWith(
        expect.objectContaining({ category: 'cement', subcategories: ['opc'] }), undefined, expect.any(AbortSignal)
      ),
    );
    expect(await screen.findByTestId('shelf-heading')).toHaveTextContent('Ordinary Portland Cement (OPC)');
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'Cement & binders' })).toHaveAttribute('href', '/materials?category=cement');
    expect(screen.getByRole('button', { name: /Remove filter Ordinary Portland Cement/ })).toBeInTheDocument();

    // The arrow folds it away.
    fireEvent.click(screen.getByRole('button', { name: 'Hide Cement & binders sub-categories' }));
    expect(screen.queryByTestId('subcategories-cement')).toBeNull();
  });

  test('a sub-category opens to its types; a type replaces its sub-category, and reads as its own page', async () => {
    const { fetchCatalogue, fetchCataloguePage } = await import('../../../shared/api/orders.api');
    const opc = { subcategory: 'opc', subcategoryName: 'OPC' };
    vi.mocked(fetchCatalogue).mockResolvedValue([
      { ...CATALOGUE[0]!, ...opc, productType: 'opc_53_grade', productTypeName: 'OPC 53 Grade' },
      { ...CATALOGUE[1]!, ...opc, productType: 'opc_43_grade', productTypeName: 'OPC 43 Grade' },
      { ...CATALOGUE[2]!, subcategory: 'ppc', subcategoryName: 'PPC' },
    ]);
    shelfAt('/materials?category=cement&subcategory=opc,ppc');
    const asked = (subcategories: string[] | undefined) =>
      vi.waitFor(() =>
        expect(vi.mocked(fetchCataloguePage)).toHaveBeenLastCalledWith(expect.objectContaining({ subcategories }), undefined, expect.any(AbortSignal)),
      );

    // OPC is ticked, so it is open; PPC has no types to open to.
    const types = await screen.findByTestId('types-opc');
    expect(screen.queryByTestId('types-ppc')).toBeNull();
    const grade53 = within(types).getByRole('checkbox', { name: /OPC 53 Grade/ });
    expect(grade53.closest('label')).toHaveTextContent('(1)');

    // 53 Grade takes OPC's place, or it would narrow nothing. PPC stays.
    fireEvent.click(grade53);
    await asked(['ppc', 'opc_53_grade']);
    const subs = screen.getByTestId('subcategories-cement');
    expect(within(subs).getByRole('checkbox', { name: /^OPC ?\(2\)/ })).toBePartiallyChecked();

    fireEvent.click(within(subs).getByRole('checkbox', { name: /^PPC ?\(1\)/ }));
    await asked(['opc_53_grade']);
    expect(screen.getByTestId('shelf-heading')).toHaveTextContent('OPC 53 Grade');
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'OPC' })).toHaveAttribute('href', '/materials?category=cement&subcategory=opc');
    expect(screen.getByRole('button', { name: 'Remove filter OPC 53 Grade' })).toBeInTheDocument();

    // Ticking the whole of OPC takes its type's place back.
    fireEvent.click(within(subs).getByRole('checkbox', { name: /^OPC ?\(2\)/ }));
    await asked(['opc']);
  });
});
