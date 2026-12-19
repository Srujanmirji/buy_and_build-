import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AdminSubcategory, Category } from '@buybuild/contracts/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AddProductsSheet, BrandOnSale } from '../components/AddProductsSheet';
import { newProductsTemplate, planNewProducts, type KnownCatalogue } from '../new-products-sheet';

const category = (slug: string, name: string): Category => ({ slug, name, sortOrder: 0, isActive: true });
const shelf = (slug: string, categorySlug: string, name: string, parentSlug: string | null = null): AdminSubcategory => ({
  slug,
  categorySlug,
  name,
  parentSlug,
  sortOrder: 0,
  isActive: true,
  productCount: 0,
});

const CATEGORIES = [category('plumbing', 'Sanitary & Plumbing'), category('cement', 'Cement')];
const SUBCATEGORIES = [
  shelf('pipes_fittings', 'plumbing', 'Pipes & Fittings'),
  shelf('elbows', 'plumbing', 'Elbows (90°, 45°)', 'pipes_fittings'),
];
const KNOWN: KnownCatalogue = {
  skuCodes: new Set(['old-1']),
  brandNames: ['Astral'],
  categories: CATEGORIES,
  subcategories: SUBCATEGORIES,
};

const HEADER = 'Product code,Product,Brand,Size,Category,Unit,GST %,HSN code,Description,Key features,Specifications,Group,Options';
const PLACE = 'Sanitary & Plumbing > Pipes & Fittings > "Elbows (90°, 45°)"'.replace(/"/g, '');
const row = (cells: Partial<Record<'code' | 'name' | 'brand' | 'size' | 'place' | 'gst' | 'group' | 'options', string>> = {}) =>
  [
    cells.code ?? 'ast-elbow-1',
    cells.name ?? 'Astral CPVC Elbow 1 inch',
    cells.brand ?? 'Astral',
    cells.size ?? '1 inch',
    `"${cells.place ?? PLACE}"`,
    'piece',
    cells.gst ?? '18',
    '3917',
    'Turns a water line.',
    'CPVC | For hot water',
    'Size: 1 inch',
    cells.group ?? 'Astral CPVC Elbow',
    cells.options ?? 'Size: 1 inch',
  ].join(',');
const plan = (...rows: string[]) => planNewProducts([HEADER, ...rows].join('\r\n'), KNOWN);

describe('the new products sheet', () => {
  it('turns a row into a product on the right shelf, as one size of its group', () => {
    const { products, problems, groupCount, newBrands } = plan(row());
    expect(problems).toEqual([]);
    expect([groupCount, newBrands]).toEqual([1, []]);
    expect(products).toEqual([
      {
        skuCode: 'ast-elbow-1',
        name: 'Astral CPVC Elbow 1 inch',
        brandName: 'Astral',
        category: 'plumbing',
        subcategory: 'pipes_fittings',
        productType: 'elbows',
        specification: '1 inch',
        unit: 'piece',
        gstRateBp: 1800,
        hsnCode: '3917',
        description: 'Turns a water line.',
        features: ['CPVC', 'For hot water'],
        specs: [{ label: 'Size', value: '1 inch' }],
        group: { name: 'Astral CPVC Elbow', options: [{ name: 'Size', value: '1 inch' }] },
      },
    ]);
  });

  it('leaves existing products alone and names brands it will make, once each', () => {
    const result = plan(
      row({ code: 'OLD-1' }),
      row({ code: 'a-1', brand: 'Prince' }),
      row({ code: 'a-2', brand: 'prince', size: '2 inch', options: 'Size: 2 inch' }),
    );
    expect(result.alreadyThere).toBe(1);
    expect(result.newBrands).toEqual(['Prince']);
    expect(result.products).toHaveLength(2);
  });

  it.each([
    [row({ place: 'Plumbing > Pipes' }), /Row 2 \(ast-elbow-1\): there is no category "Plumbing > Pipes"/],
    [row({ gst: 'abc' }), /not a GST rate/],
    [row({ name: '' }), /Product is empty/],
    [row({ code: 'a b' }), /a product code is/],
    [row({ options: '' }), /both Group and Options/],
    [row({ options: '1 inch' }), /write Options as/],
  ])('names the mistake and leaves the row out', (bad, says) => {
    const result = plan(bad);
    expect(result.products).toEqual([]);
    expect(result.problems[0]).toMatch(says);
  });

  it('refuses the same size twice, other option names in one group, and the same code twice', () => {
    const { products, problems } = plan(
      row(),
      row({ code: 'b' + '-1' }),
      row({ code: 'b-2', options: 'Colour: Grey' }),
      row({ code: 'ast-elbow-1', options: 'Size: 3 inch' }),
    );
    expect(products).toHaveLength(1);
    expect(problems).toHaveLength(3);
    expect(problems[0]).toMatch(/already has 1 inch/);
    expect(problems[1]).toMatch(/has the options Size/);
    expect(problems[2]).toMatch(/in the sheet twice/);
  });

  it('says when it is another file, and its own example is a valid row', () => {
    expect(planNewProducts('a,b\n1,2', KNOWN).problems[0]).toMatch(/has no Product code/);
    const example = planNewProducts(newProductsTemplate(), KNOWN);
    expect(example.problems).toEqual([]);
    expect(example.products).toHaveLength(1);
  });
});

describe('in the admin', () => {
  const posts: { url: string; body: { items?: unknown[] } }[] = [];
  beforeEach(() => {
    posts.length = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          const body = JSON.parse(String(init.body)) as { items?: unknown[] };
          posts.push({ url, body });
          return Response.json(url.endsWith('/visibility') ? { updated: 7 } : { added: body.items?.length ?? 0, skipped: [], newBrands: [] });
        }
        if (url.includes('/brands')) return Response.json([{ slug: 'astral', name: 'Astral', sortOrder: 0, isActive: true, productCount: 7 }]);
        if (url.includes('/subcategories')) return Response.json(SUBCATEGORIES);
        if (url.includes('/categories')) return Response.json(CATEGORIES);
        return Response.json({ items: [], total: 0, page: 1, limit: 200, needsBrandCount: 0, needsGstCount: 0 });
      }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows what will be added, then adds it fifty at a time', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn(async () => {});
    render(<AddProductsSheet onDone={onDone} />);
    const rows = Array.from({ length: 60 }, (_, index) => row({ code: `p-${index}`, options: `Size: ${index} mm` }));
    const sheet = new File([[HEADER, ...rows].join('\n')], 'new.csv', { type: 'text/csv' });
    await user.upload(screen.getByLabelText('Upload the new products sheet'), sheet);

    const found = await screen.findByTestId('new-products-plan');
    expect(found).toHaveTextContent('60 new products to add');
    expect(found).toHaveTextContent('1 product with sizes');
    expect(posts).toHaveLength(0);

    await user.click(within(found).getByRole('button', { name: 'Add 60 products' }));
    expect(await screen.findByText('60 products added and on the site.')).toBeInTheDocument();
    expect(posts.map((post) => [post.url, post.body.items?.length])).toEqual([
      ['/v1/admin/products/import', 50],
      ['/v1/admin/products/import', 10],
    ]);
    expect(onDone).toHaveBeenCalled();
  });

  it('asks before hiding a whole brand', async () => {
    const user = userEvent.setup();
    render(<BrandOnSale onDone={async () => {}} productCount={7} />);
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Brand' }), await screen.findByRole('option', { name: 'Astral (7)' }));
    await user.click(screen.getByRole('button', { name: 'Hide from buyers' }));
    expect(posts).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Yes, hide them' }));
    expect(await screen.findByText('7 products hidden from buyers.')).toBeInTheDocument();
    expect(posts).toEqual([{ url: '/v1/admin/products/visibility', body: { brand: 'astral', isActive: false } }]);
  });
});
