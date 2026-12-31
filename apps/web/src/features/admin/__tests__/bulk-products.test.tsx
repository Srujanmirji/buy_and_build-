import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ProductDetailsRow } from '@buybuild/contracts/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { uploadProductPhoto } from '../bulk-products.api';
import { BulkProductsView } from '../components/BulkProductsView';
import { decodeSheet, makeSheet, parseCsv, photoTarget, planSheet } from '../product-sheet';

const product = (skuCode: string, more: Partial<ProductDetailsRow> = {}): ProductDetailsRow => ({
  skuCode,
  name: `Product ${skuCode}`,
  brandName: 'UltraTech',
  specification: '50 kg',
  categoryName: 'Cement',
  subcategoryName: 'OPC',
  productTypeName: 'OPC 53 Grade',
  unit: 'bag',
  hsnCode: null,
  description: '',
  features: [],
  specs: [],
  photoCount: 0,
  ...more,
});

const FULL = product('imp-0002', {
  name: '12" Steel Tape, "FatMax"',
  hsnCode: '2523',
  description: 'For slabs.\nAnd beams, in ₹.',
  features: ['Sets fast', '-5°C safe'],
  specs: [{ label: 'Grade', value: 'OPC 53: high' }],
  photoCount: 2,
});

const problem = (status: number, detail: string) =>
  Response.json({ type: 'about:blank', title: 'Error', status, code: 'ERROR', detail }, { status });

/** The sheet with some cells filled in, as Excel would save it. */
function filled(products: ProductDetailsRow[], cells: Record<string, Record<string, string>>): string {
  const [header = [], ...rows] = parseCsv(makeSheet(products));
  const quoted = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const next = rows.map((row) =>
    row.map((value, at) => cells[row[0] ?? '']?.[header[at] ?? ''] ?? value).map(quoted).join(','),
  );
  return [header.join(','), ...next].join('\r\n');
}

describe('the details sheet', () => {
  it('reads back exactly what it wrote, so an untouched sheet changes nothing', () => {
    const products = [product('imp-0001'), FULL, product('imp-0003', { description: '=1+1 is not a formula' })];
    const plan = planSheet(makeSheet(products), products);
    expect(plan).toEqual({ changes: [], counts: [], problems: [] });
  });

  it('never lets a cell run as a formula in Excel', () => {
    expect(makeSheet([product('imp-0001', { name: '=HYPERLINK("http://x")' })])).toContain(`'=HYPERLINK`);
  });

  it('plans only the filled cells, and says what replaces something', () => {
    const products = [product('imp-0001'), FULL];
    const plan = planSheet(
      filled(products, {
        'imp-0001': { Description: 'Strong cement.', 'HSN code': '25 23', Specifications: 'Grade: OPC 53 | Weight: 50 kg' },
        'imp-0002': { 'Key features': 'One | Two', Description: '' },
      }),
      products,
    );
    expect(plan.problems).toEqual([]);
    expect(plan.changes).toEqual([
      {
        skuCode: 'imp-0001',
        hsnCode: '2523',
        description: 'Strong cement.',
        specs: [
          { label: 'Grade', value: 'OPC 53' },
          { label: 'Weight', value: '50 kg' },
        ],
      },
      { skuCode: 'imp-0002', features: ['One', 'Two'] },
    ]);
    expect(plan.counts).toContainEqual({ label: 'key features', added: 0, replaced: 1 });
    expect(plan.counts).toContainEqual({ label: 'descriptions', added: 1, replaced: 0 });
  });

  it('names the row and product of each mistake, and still takes the good cells', () => {
    const products = [product('imp-0001')];
    const sheet = [
      'Product code,HSN code,Description,Specifications',
      'imp-0001,252,Good text,Grade OPC 53',
      'imp-9999,2523,,',
      'imp-0001,2523,,',
    ].join('\n');
    const plan = planSheet(sheet, products);
    expect(plan.changes).toEqual([{ skuCode: 'imp-0001', description: 'Good text' }]);
    expect(plan.problems).toHaveLength(4);
    expect(plan.problems[0]).toMatch(/Row 2 \(imp-0001\): "252" is not an HSN code/);
    expect(plan.problems[1]).toMatch(/Label: value/);
    expect(plan.problems[2]).toMatch(/Row 3: there is no product "imp-9999"/);
    expect(plan.problems[3]).toMatch(/Row 4: imp-0001 is in the sheet twice/);
  });

  it('reads semicolons, old Windows text and any other file politely', () => {
    const products = [product('imp-0001')];
    const semicolons = 'Product code;Description\r\nIMP-0001;"Cement; strong"\r\n';
    expect(planSheet(semicolons, products).changes).toEqual([{ skuCode: 'imp-0001', description: 'Cement; strong' }]);
    // 0xB0 is the degree sign in Windows text and not valid UTF-8.
    expect(decodeSheet(new Uint8Array([0x35, 0xb0, 0x43]).buffer)).toBe('5°C');
    expect(planSheet('hello', products).problems[0]).toMatch(/not the details sheet/);
  });
});

describe('a photo name', () => {
  const codes = new Set(['imp-0001', 'imp-0002', 'mat-1', 'mat-1-2']);
  it.each([
    ['imp-0001.jpg', ['imp-0001'], 1],
    ['IMP-0001.JPEG', ['imp-0001'], 1],
    ['imp-0001-2.png', ['imp-0001'], 2],
    ['imp-0001 (3).jpg', ['imp-0001'], 3],
    ['imp-0001_4.jpg', ['imp-0001'], 4],
    ['imp-0001+imp-0002.jpg', ['imp-0001', 'imp-0002'], 1],
    ['imp-0001 + imp-0002-2.jpg', ['imp-0001', 'imp-0002'], 2],
    // A real code that looks like "mat-1, photo 2" is that product.
    ['mat-1-2.jpg', ['mat-1-2'], 1],
  ])('%s', (name, skuCodes, position) => {
    expect(photoTarget(name, codes)).toEqual({ skuCodes, position });
  });

  it.each(['IMG_2031.jpg', 'imp-00012.jpg', 'imp-0001+imp-9999.jpg', '-2.jpg', '.jpg'])('%s is nobody', (name) => {
    expect(photoTarget(name, codes)).toBeNull();
  });
});

describe('Photos & details', () => {
  let stored: ProductDetailsRow[];
  const posts: { url: string; body: unknown }[] = [];
  let refuse: ((url: string) => Response | null) | null;

  beforeEach(() => {
    stored = [product('imp-0001'), FULL];
    posts.length = 0;
    refuse = null;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/brands')) return Response.json([]);
        if (init?.method !== 'POST') return Response.json({ items: stored });
        const refused = refuse?.(url);
        if (refused) return refused;
        posts.push({ url, body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body });
        return Response.json({ updated: 1, url: '/x', skuCodes: [] });
      }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  const photo = (name: string, type = 'image/jpeg') => new File(['x'], name, { type });

  it('uploads each photo to its product, main photos first', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<BulkProductsView />);
    await user.upload(await screen.findByLabelText('Choose product photos'), [
      photo('imp-0001-2.jpg'),
      photo('imp-0001.jpg'),
      photo('imp-0002.jpg'),
      photo('holiday.heic', 'image/heic'),
    ]);

    const chosen = screen.getByRole('list', { name: 'Chosen photos' });
    expect(within(chosen).getByText(/Product imp-0001 · photo 2/)).toBeInTheDocument();
    expect(within(chosen).getByText(/save them as JPEG first/)).toBeInTheDocument();
    expect(screen.getByText('1 photo will replace a main photo that is already there.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Upload 3 photos' }));
    expect(await screen.findByText('3 of 4 added')).toBeInTheDocument();
    expect(posts.map((post) => post.url)).toEqual([
      '/v1/admin/products/photos?codes=imp-0001&position=1',
      '/v1/admin/products/photos?codes=imp-0002&position=1',
      '/v1/admin/products/photos?codes=imp-0001&position=2',
    ]);
  });

  it('lets a photo with any other name be given a code by hand', async () => {
    const user = userEvent.setup();
    render(<BulkProductsView />);
    await user.upload(await screen.findByLabelText('Choose product photos'), [photo('IMG_2031.jpg')]);
    expect(screen.getByRole('button', { name: 'Upload 0 photos' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Upload 0 photos' })).toHaveAccessibleDescription('No photo is ready to upload.');

    await user.type(screen.getByLabelText('Product code for IMG_2031.jpg'), 'imp-0001');
    await user.tab();
    await user.click(screen.getByRole('button', { name: 'Upload 1 photo' }));
    await waitFor(() => expect(posts).toHaveLength(1));
  });

  it('keeps going past a photo that fails, says why, and can try it again', async () => {
    const user = userEvent.setup();
    refuse = (url) => (url.includes('imp-0001') ? problem(400, 'That photo could not be read.') : null);
    render(<BulkProductsView />);
    await user.upload(await screen.findByLabelText('Choose product photos'), [photo('imp-0001.jpg'), photo('imp-0002.jpg')]);
    await user.click(screen.getByRole('button', { name: 'Upload 2 photos' }));

    expect(await screen.findByText('That photo could not be read.')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 added')).toBeInTheDocument();
    refuse = null;
    await user.click(screen.getByRole('button', { name: 'Upload 1 photo' }));
    expect(await screen.findByText('2 of 2 added')).toBeInTheDocument();
  });

  it('does not offer to send a photo again that can never be accepted', async () => {
    const user = userEvent.setup();
    refuse = (url) =>
      url.includes('imp-0001')
        ? Response.json(
            { type: 'about:blank', title: 'Error', status: 400, code: 'IMAGE_UNREADABLE', detail: 'That photo could not be read. Try another one.' },
            { status: 400 },
          )
        : null;
    render(<BulkProductsView />);
    await user.upload(await screen.findByLabelText('Choose product photos'), [photo('imp-0001.jpg'), photo('imp-0002.jpg')]);
    await user.click(screen.getByRole('button', { name: 'Upload 2 photos' }));

    expect(await screen.findByText('That photo could not be read. Try another one.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Upload 1 photo' })).not.toBeInTheDocument();
  });

  it('can be cancelled part way, keeping the photos and codes for another try', async () => {
    const user = userEvent.setup();
    const answer = vi.mocked(fetch).getMockImplementation();
    vi.mocked(fetch).mockImplementation((url, init) =>
      String(url).includes('codes=imp-0002')
        ? new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason)))
        : answer!(url, init),
    );
    render(<BulkProductsView />);
    await user.upload(await screen.findByLabelText('Choose product photos'), [photo('imp-0001.jpg'), photo('IMG_2031.jpg')]);
    await user.type(screen.getByLabelText('Product code for IMG_2031.jpg'), 'imp-0002');
    await user.tab();
    await user.click(screen.getByRole('button', { name: 'Upload 2 photos' }));

    expect(await screen.findByText('Uploading 2 of 2…')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Upload progress' })).toHaveValue(1);
    expect(screen.queryByText('No photo is ready to upload.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel upload' }));

    const said = await screen.findByText('Upload cancelled. 1 of 2 added');
    await waitFor(() => expect(said).toHaveFocus());
    expect(screen.queryByRole('button', { name: 'Cancel upload' })).not.toBeInTheDocument();
    expect(screen.getByText(/12" Steel Tape.* · main photo/)).toBeInTheDocument();

    vi.mocked(fetch).mockImplementation(answer!);
    await user.click(screen.getByRole('button', { name: 'Upload 1 photo' }));
    expect(await screen.findByText('2 of 2 added')).toBeInTheDocument();
    expect(posts).toHaveLength(2);
  });

  it('stops at once when cancelled while waiting for a busy server', async () => {
    refuse = () => problem(429, 'Too many at once.');
    const controller = new AbortController();
    const pending = uploadProductPhoto(photo('imp-0001.jpg'), { skuCodes: ['imp-0001'], position: 1 }, controller.signal);
    await new Promise((resolve) => setTimeout(resolve, 20));
    controller.abort();
    await expect(pending).rejects.toBe(controller.signal.reason);
    expect(posts).toHaveLength(0);
  });

  it('shows what a sheet will change before saving any of it', async () => {
    const user = userEvent.setup();
    render(<BulkProductsView />);
    const sheet = filled(stored, { 'imp-0001': { Description: 'Strong cement.', 'HSN code': 'x' } });
    await user.upload(await screen.findByLabelText('Upload the filled sheet'), new File([sheet], 'filled.csv', { type: 'text/csv' }));

    const plan = await screen.findByTestId('sheet-plan');
    expect(plan).toHaveTextContent('filled.csv: 1 product will change');
    expect(plan).toHaveTextContent('1 new descriptions');
    expect(plan).toHaveTextContent('1 problem. These will not be saved');
    expect(posts).toHaveLength(0);

    await user.click(within(plan).getByRole('button', { name: 'Save 1 product' }));
    expect(await screen.findByText('1 product updated.')).toBeInTheDocument();
    expect(posts).toEqual([
      { url: '/v1/admin/products/details', body: { items: [{ skuCode: 'imp-0001', description: 'Strong cement.' }] } },
    ]);
  });

  it('sends a long sheet fifty products at a time', async () => {
    stored = Array.from({ length: 120 }, (_, index) => product(`sku-${index}`));
    const user = userEvent.setup();
    render(<BulkProductsView />);
    const sheet = filled(stored, Object.fromEntries(stored.map(({ skuCode }) => [skuCode, { Description: 'Text.' }])));
    await user.upload(await screen.findByLabelText('Upload the filled sheet'), new File([sheet], 'all.csv', { type: 'text/csv' }));
    await user.click(await screen.findByRole('button', { name: 'Save 120 products' }));
    expect(await screen.findByText('120 products updated.')).toBeInTheDocument();
    expect(posts.map((post) => (post.body as { items: unknown[] }).items.length)).toEqual([50, 50, 20]);
  });

  it('explains an Excel file, an empty catalogue, and a failed load', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<BulkProductsView />);
    await user.upload(await screen.findByLabelText('Upload the filled sheet'), new File(['x'], 'details.xlsx'));
    expect(await screen.findByRole('alert')).toHaveTextContent('CSV UTF-8');
    unmount();

    stored = [];
    const empty = render(<BulkProductsView />);
    expect(await screen.findByText(/no products on sale yet/)).toBeInTheDocument();
    empty.unmount();

    vi.stubGlobal('fetch', vi.fn(async () => problem(503, 'Database is away.')));
    render(<BulkProductsView />);
    expect(await screen.findByText(/Database is away/)).toBeInTheDocument();
  });
});
