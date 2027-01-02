import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { MaterialProductDetailPage } from '../routes/MaterialProductDetailPage';
import { listMarkupFaults } from '../../../test/list-markup';

/**
 * The grid has read the catalogue since materials went server-side; this page
 * kept a hard-coded copy, so a repriced product showed one number on the shelf
 * and another on its own page — with checkout billing a third.
 */
// These tests cover the cart and checkout, which are switched off while
// materials take enquiries (shared/lib/materials-ordering.ts). They run with
// ordering on, as it will be when delivery comes back.
vi.mock('../../../shared/lib/materials-ordering', () => ({ MATERIALS_ORDERING: true }));

vi.mock('../../../shared/api/orders.api', async () => {
  const { facetsFrom, pagedFrom } = await import('../../../test/catalogue-page-mock');
  const fetchCatalogue = vi.fn();
  return {
    fetchCatalogue,
    fetchCataloguePage: pagedFrom(fetchCatalogue),
    fetchCatalogueFacets: facetsFrom(fetchCatalogue),
  };
});

// The sellers who stock it, for the stock and dispatch tiles by the price.
vi.mock('../../../shared/api/marketplace.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../shared/api/marketplace.api')>()),
  fetchProductOptions: vi.fn(async () => ({ group: null })),
  fetchSellersStocking: vi.fn(async () => ({
    items: [
      { id: '22222222-2222-4222-8222-222222222222', businessName: 'Pricier Traders', inStock: true, pricePaise: 52000, stockQty: 40, dispatchDays: 3 },
      { id: '11111111-1111-4111-8111-111111111111', businessName: 'Hubli Building Mart', inStock: true, pricePaise: 47500, stockQty: 993, dispatchDays: 1 },
    ],
  })),
}));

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
    // With its 28% GST, as checkout adds it: ₹475 is ₹608.
    expect(screen.getAllByText(/₹608/)[0]).toBeInTheDocument();
    expect(screen.queryByText(/₹475/)).toBeNull();
  });

  it('prices with GST, and claims no discount an MRP below that price does not give', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([
      { ...sku('mat-101', 'UltraTech Cement', 47500), mrpPaise: 52000 },
    ] as never);

    renderAt('mat-101');

    // The main price, and the same seller's row in the list below it.
    expect((await screen.findAllByText('₹608')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/incl\. GST/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/% off/i)).toBeNull();
    expect(screen.queryByText(/MRP/)).toBeNull();
    // The minimum order of 5, with GST worked on the line as the server does.
    expect(await screen.findByText('₹3,040')).toBeInTheDocument();
  });

  it('shows the discount when the MRP is above the price with GST', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([
      { ...sku('mat-101', 'UltraTech Cement', 30000), mrpPaise: 40000, gstRateBp: 1800 },
    ] as never);

    renderAt('mat-101');

    expect((await screen.findAllByText('₹354')).length).toBeGreaterThan(0);
    expect(screen.getByText('MRP ₹400')).toBeInTheDocument();
    expect(screen.getByText('11% off')).toBeInTheDocument();
  });

  it('works GST out on the whole line for the Total, as the server bills it', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([sku('mat-101', 'UltraTech Cement', 10001)] as never);

    renderAt('mat-101');

    // 5 × ₹100.01 is ₹500.05, plus 28% of it is ₹640.06. GST per bag, times
    // five, would be ₹640.05.
    expect(await screen.findByText('₹640.06')).toBeInTheDocument();
  });

  it('prices related products as their range with GST, never an exact price', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([
      sku('mat-101', 'UltraTech Cement', 47500),
      // ₹400 + 28% is ₹512; the server's range round it.
      { ...sku('mat-102', 'ACC Cement', 40000), priceRange: { lowPaise: 48000, highPaise: 54000 } },
    ] as never);

    renderAt('mat-101');

    const related = (await screen.findByRole('heading', { name: /you may also need/i })).closest('section');
    expect(await within(related as HTMLElement).findByText('₹480 – ₹540')).toBeInTheDocument();
    expect(within(related as HTMLElement).queryByText('₹512')).toBeNull();
    expect(within(related as HTMLElement).queryByText('₹400')).toBeNull();
  });

  it('asks nobody to compare sellers when there is only one', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([sku('mat-101', 'UltraTech Cement', 47500)] as never);

    renderAt('mat-101');

    const description = (await screen.findByRole('heading', { name: 'Product Description' }))
      .nextElementSibling;
    expect(description?.textContent).toBe('UltraTech Cement, 50kg bag.');
    // The category fetch returns this product again; it is still one seller.
    expect(screen.queryByText(/sellers deliver this to you/)).toBeNull();
  });

  it('makes no promises about suppliers, invoices or packaging that nothing checks', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([sku('mat-101', 'UltraTech Cement', 47500)] as never);

    renderAt('mat-101');

    await screen.findByText('Product Description');
    expect(screen.queryByText(/batch-level|authenticity|traceab|verified (supplier|depot)|GST invoic/i)).toBeNull();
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

  it('stays where the buyer is reading when another size is chosen, and shows that size', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    const { fetchProductOptions } = await import('../../../shared/api/marketplace.api');
    vi.mocked(fetchProductOptions).mockResolvedValue({
      group: {
        name: 'Apex Ultima',
        optionNames: ['Pack'],
        options: [
          { skuCode: 'mat-200', values: { Pack: '200 ml' } },
          { skuCode: 'mat-1000', values: { Pack: '1 L' } },
        ],
      },
    });
    const names: Record<string, string> = { 'mat-200': 'Apex Ultima - 200 ml', 'mat-1000': 'Apex Ultima - 1 L' };
    let answer: () => void = () => undefined;
    vi.mocked(fetchCatalogue).mockImplementation((async (query?: { codes?: string[] }) => {
      const code = query?.codes?.[0];
      if (!code) return [];
      if (code === 'mat-1000') await new Promise<void>((resolve) => (answer = resolve));
      return [sku(code, names[code] ?? code, 38000)];
    }) as never);

    renderAt('mat-200');
    const oneLitre = await screen.findByRole('link', { name: 'Pack 1 L' });
    document.documentElement.scrollTop = 400;
    await userEvent.click(oneLitre);

    // Its data is still on the way: the page stays up, not the list, not a blank.
    expect(screen.getByRole('heading', { level: 1, name: 'Apex Ultima - 200 ml' })).toBeInTheDocument();
    expect(screen.queryByText('the materials list')).toBeNull();
    expect(screen.queryByText('Loading product…')).toBeNull();

    answer();
    expect(await screen.findByRole('heading', { level: 1, name: 'Apex Ultima - 1 L' })).toBeInTheDocument();
    expect(document.documentElement.scrollTop).toBe(400);
  });

  it("shows the admin's specifications in order, the HSN code and the description", async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([
      {
        ...sku('mat-101', 'UltraTech Cement', 47500),
        specs: [
          { label: 'Grade', value: 'OPC 53' },
          { label: 'Setting time', value: '30 min' },
        ],
        description: 'For slabs and columns.\n\nStore off the ground.',
        hsnCode: '2523',
      },
    ] as never);

    renderAt('mat-101');

    // Specifications are their own tab, as on GoBuildMart.
    fireEvent.click(await screen.findByRole('tab', { name: 'Key Specifications' }));
    const table = within((await screen.findByText('Technical Specifications')).closest('section') as HTMLElement);
    const labels = table.getAllByRole('term').map((term) => term.textContent);
    expect(labels.indexOf('Grade')).toBeGreaterThan(labels.indexOf('Pack / unit'));
    expect(labels.indexOf('Setting time')).toBe(labels.indexOf('Grade') + 1);
    expect(table.getByText('OPC 53')).toBeInTheDocument();
    expect(table.getByText('2523')).toBeInTheDocument();
    expect(table.getByText('28%')).toBeInTheDocument();

    const description = screen.getByTestId('product-description');
    expect(within(description).getAllByText(/./).map((p) => p.textContent)).toEqual([
      'For slabs and columns.',
      'Store off the ground.',
    ]);
  });

  it('shows every photo as a thumbnail, every level in the breadcrumb, and the particulars under the description', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([
      {
        ...sku('mat-101', 'UltraTech Cement', 47500),
        imageUrl: 'https://cdn.example.com/front.jpg',
        images: ['https://cdn.example.com/back.jpg', 'https://cdn.example.com/front.jpg'],
        subcategory: 'opc',
        subcategoryName: 'Ordinary Portland Cement (OPC)',
        hsnCode: '2523',
      },
    ] as never);

    renderAt('mat-101');

    // The main photo and one more; the repeat is shown once.
    await screen.findByRole('heading', { level: 1, name: /UltraTech Cement/ });
    expect(screen.getAllByRole('button', { pressed: false }).concat(screen.getAllByRole('button', { pressed: true }))
      .filter((button) => button.querySelector('img'))).toHaveLength(2);

    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    expect(within(crumbs).getByRole('link', { name: 'Ordinary Portland Cement (OPC)' })).toHaveAttribute(
      'href',
      '/materials?category=cement&subcategory=opc',
    );
    expect(crumbs).toHaveTextContent('UltraTech Cement');

    const particulars = screen.getByTestId('product-particulars');
    expect(particulars).toHaveTextContent('CodeMAT-101');
    expect(particulars).toHaveTextContent('Sub-categoryOrdinary Portland Cement (OPC)');
    expect(particulars).toHaveTextContent('HSN code2523');
  });

  it('shows the details as tabs: key features and dimensions get their own', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([
      {
        ...sku('mat-101', 'UltraTech Cement', 47500),
        specs: [
          { label: 'Grade', value: 'OPC 53' },
          { label: 'Net weight', value: '50 kg' },
        ],
        features: ['Quick setting', 'Low heat of hydration'],
      },
    ] as never);

    renderAt('mat-101');

    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(
      expect.arrayContaining(['Description', 'Key Specifications', 'Key Features', 'Dimensions']),
    );
    expect(screen.getByRole('tab', { name: 'Description' })).toHaveAttribute('aria-selected', 'true');
    // Hidden until chosen.
    expect(screen.queryByRole('heading', { name: 'Key Features' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Key Features' }));
    expect(within(screen.getByTestId('product-features')).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Quick setting',
      'Low heat of hydration',
    ]);

    fireEvent.click(screen.getByRole('tab', { name: 'Dimensions' }));
    const dimensions = within(screen.getByRole('tabpanel'));
    expect(dimensions.getByText('Net weight')).toBeInTheDocument();
    expect(dimensions.queryByText('Grade')).toBeNull();

    // The weight is not repeated among the specifications.
    fireEvent.click(screen.getByRole('tab', { name: 'Key Specifications' }));
    expect(within(screen.getByRole('tabpanel')).queryByText('Net weight')).toBeNull();
  });

  it('by the price: the best seller\'s stock and dispatch, then HSN and GST, as GoBuildMart shows them', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([{ ...sku('mat-101', 'UltraTech Cement', 47500), hsnCode: '2523' }] as never);

    renderAt('mat-101');

    const facts = await screen.findByTestId('picked-seller-facts');
    // The cheapest seller in stock, not the first listed.
    expect(facts).toHaveTextContent('993 bag');
    expect(facts).toHaveTextContent('1 Day');
    expect(screen.getByTestId('tax-strip')).toHaveTextContent('HSN: 2523');
    expect(screen.getByTestId('tax-strip')).toHaveTextContent('GST: 28%');
    expect(listMarkupFaults(document.body)).toEqual([]);
  });

  it('the thumbnails sit in a row under the main photo', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([
      { ...sku('mat-101', 'UltraTech Cement', 47500), imageUrl: 'https://img.example/a.jpg', images: ['https://img.example/b.jpg'] },
    ] as never);

    renderAt('mat-101');

    const row = await screen.findByTestId('product-thumbnails');
    expect(within(row).getAllByRole('button', { name: /Show product image/ })).toHaveLength(2);
    // After the main photo in the page, so it reads beneath it.
    const main = screen.getByAltText('UltraTech Cement product view 1');
    expect(main.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('the breadcrumb goes down to the type, each level a filtered list', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([
      { ...sku('mat-101', 'UltraTech Cement', 47500), subcategory: 'opc', subcategoryName: 'OPC', productType: 'opc_53_grade', productTypeName: 'OPC 53 Grade' },
    ] as never);

    renderAt('mat-101');

    const crumbs = within(await screen.findByRole('navigation', { name: 'Breadcrumb' }));
    expect(crumbs.getByRole('link', { name: 'OPC' })).toHaveAttribute('href', '/materials?category=cement&subcategory=opc');
    expect(crumbs.getByRole('link', { name: 'OPC 53 Grade' })).toHaveAttribute('href', '/materials?category=cement&subcategory=opc_53_grade');
  });

  it('a product nobody has described shows no empty rows and falls back to its one-line summary', async () => {
    const { fetchCatalogue } = await import('../../../shared/api/orders.api');
    vi.mocked(fetchCatalogue).mockResolvedValue([sku('mat-101', 'UltraTech Cement', 47500)] as never);

    renderAt('mat-101');

    const table = within((await screen.findByText('Technical Specifications')).closest('section') as HTMLElement);
    expect(table.queryByText('HSN code')).toBeNull();
    const particulars = within(screen.getByTestId('product-particulars'));
    for (const label of ['HSN code', 'Sub-category', 'Type']) expect(particulars.queryByText(label)).toBeNull();
    expect(particulars.getByText('GST rate')).toBeInTheDocument();
    expect(particulars.queryByText('—')).toBeNull();
    expect(screen.queryByTestId('product-description')).toBeNull();
    expect(screen.getByText(/UltraTech Cement, 50kg bag\./)).toBeInTheDocument();
  });
});
