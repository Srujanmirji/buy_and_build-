import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render as bareRender, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ProductsView } from '../components/ProductsView';
import * as client from '../admin.api';

const render = (ui: React.ReactElement) => bareRender(ui, { wrapper: MemoryRouter });

const CATEGORIES = [
  { slug: 'cement', name: 'Cement & binders', sortOrder: 10, isActive: true },
  { slug: 'steel', name: 'Steel & reinforcement', sortOrder: 20, isActive: true },
];

const product = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  skuCode: 'mat-101',
  name: 'UltraTech 53 Grade Cement',
  category: 'cement',
  categoryName: 'Cement & binders',
  brand: 'UltraTech',
  specification: '50kg bag',
  unit: 'bag',
  gstRateBp: 2800,
  imageUrl: null,
  isQrVerified: false,
  isActive: true,
  offerCount: 3,
  ...over,
});

/**
 * One page of products, the way the server answers now.
 *
 * The two counts are catalogue-wide on purpose — the screen shows them as "how
 * much work is left", not "how much is on this page".
 */
const page = (items: unknown[], over: Record<string, unknown> = {}) => ({
  items,
  total: items.length,
  page: 1,
  limit: 50,
  needsBrandCount: 0,
  needsGstCount: 0,
  ...over,
});

describe('The product list in the console', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(client, 'fetchAdminCategories').mockResolvedValue(CATEGORIES as never);
    vi.spyOn(client, 'fetchAdminSubcategories').mockResolvedValue([]);
  });

  test('an empty catalogue says so rather than looking broken', async () => {
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(page([]) as never);

    render(<ProductsView />);

    await waitFor(() => expect(screen.getByTestId('products-empty')).toBeInTheDocument());
  });

  test('a product with a photo shows it, lazily and at a fixed size', async () => {
    // 492 imported rows against a remote CDN: without lazy loading that is one
    // request per row on open, for rows nobody has scrolled to.
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(
      page([product({ imageUrl: 'https://cdn.example.com/cement.webp' })]) as never,
    );

    render(<ProductsView />);

    const img = await screen.findByTestId('product-thumb');
    expect(img).toHaveAttribute('src', 'https://cdn.example.com/cement.webp');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('width', '40');
  });

  test('no photo is a placeholder, not a broken image', async () => {
    // 601 of the 613 products on sale have no image. The browser's broken-image
    // icon on every one of them would read as six hundred faults.
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(
      page([product({ imageUrl: null })]) as never,
    );

    render(<ProductsView />);

    await waitFor(() => expect(screen.getByText('mat-101')).toBeInTheDocument());
    expect(screen.queryByTestId('product-thumb')).not.toBeInTheDocument();
  });

  test('an image that fails to load falls back to the placeholder', async () => {
    // These URLs point at a competitor's CDN, which can break or swap them.
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(
      page([product({ imageUrl: 'https://cdn.example.com/gone.webp' })]) as never,
    );

    render(<ProductsView />);

    const img = await screen.findByTestId('product-thumb');
    fireEvent.error(img);

    await waitFor(() =>
      expect(screen.queryByTestId('product-thumb')).not.toBeInTheDocument(),
    );
  });

  test('shows how many sellers price each product, before it can be retired', async () => {
    // Retiring a product takes every live offer on it off sale. That is worth
    // seeing before the decision rather than discovering after.
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(page([product()]) as never);

    render(<ProductsView />);

    await waitFor(() => expect(screen.getByText('mat-101')).toBeInTheDocument());
    expect(screen.getByText('28%')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  test('GST is typed as a percentage and sent as basis points', async () => {
    // 2800 in a box labelled GST invites someone to type 28, which the API
    // accepts as 0.28% — a real rate, and not the one meant.
    const save = vi.spyOn(client, 'saveProduct').mockResolvedValue(product() as never);
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(page([]) as never);

    render(<ProductsView />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Add a product/i })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /Add a product/i }));

    fireEvent.change(screen.getByLabelText('Product code'), { target: { value: 'mat-201' } });
    fireEvent.change(screen.getByLabelText('Product name'), { target: { value: 'ACC Cement' } });
    fireEvent.change(screen.getByLabelText('Brand'), { target: { value: 'ACC' } });
    fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'bag' } });
    fireEvent.change(screen.getByLabelText('GST percent'), { target: { value: '28' } });
    fireEvent.click(screen.getByRole('button', { name: /Save product/i }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ gstRateBp: 2800 })),
    );
  });

  test('the GST field suggests no rate for any kind of goods', async () => {
    // The hint once said "Cement is 28", which went stale and would steer an
    // admin to the wrong rate. Any example rate does the same, and 18 is the
    // default the console flags as unconfirmed. The rate is the admin's call.
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(page([]) as never);

    render(<ProductsView />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Add a product/i })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /Add a product/i }));

    const field = screen.getByLabelText('GST percent').closest('label');
    expect(field).toHaveTextContent(/not the seller/i);
    expect(field).not.toHaveTextContent(/cement|steel|\d/i);
  });

  test('a GST rate finer than basis points is refused before it is sent', async () => {
    const save = vi.spyOn(client, 'saveProduct').mockResolvedValue(product() as never);
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(page([]) as never);

    render(<ProductsView />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Add a product/i })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /Add a product/i }));
    fireEvent.change(screen.getByLabelText('GST percent'), { target: { value: '18.005' } });
    fireEvent.click(screen.getByRole('button', { name: /Save product/i }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/two decimal places/i));
    expect(save).not.toHaveBeenCalled();
  });

  test('a category key is derived from the name, never typed', async () => {
    // The key is permanent because products are stored against it. Renaming
    // changes what people read, not what the data points at.
    const save = vi.spyOn(client, 'saveCategory').mockResolvedValue(CATEGORIES[0] as never);
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(page([]) as never);

    render(<ProductsView />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Add a category/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Add a category/i }));

    fireEvent.change(screen.getByLabelText('New category name'), {
      target: { value: 'Tiles & Flooring' },
    });
    expect(screen.getByText('key: tiles_flooring')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Add$/ }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ slug: 'tiles_flooring' })),
    );
  });

  test('the attention counts are catalogue-wide, not just this page', async () => {
    // The whole point of the badge is "how much work is left". Counting only
    // what is on screen tells somebody they are nearly done at row fifty of
    // six hundred.
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(
      page([product()], { total: 613, needsBrandCount: 82, needsGstCount: 540 }) as never,
    );

    render(<ProductsView />);

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Unconfirmed 18% GST · 540/i })).toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: /No brand · 82/i })).toBeInTheDocument();
  });

  test('says which slice of the catalogue is on screen', async () => {
    // Six hundred products in one table was the problem. A count that says
    // 1-50 of 613 is what makes paging comprehensible rather than mysterious.
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(
      page([product()], { total: 613 }) as never,
    );

    render(<ProductsView />);

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/1–1 of 613/));
    expect(screen.getByRole('button', { name: /Previous/i })).toBeDisabled();
  });

  test('nothing can be bulk-edited until something is selected', async () => {
    // The scope guard, said in the UI as well as the service: an unscoped rate
    // change across six hundred products is not recoverable from this screen.
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(page([product()]) as never);

    render(<ProductsView />);

    await waitFor(() => expect(screen.getByRole('table')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /Apply to/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: /Select UltraTech/i }));

    expect(await screen.findByRole('button', { name: /Apply to 1/i })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '101' } });
    expect(screen.getByRole('button', { name: /Apply to 1/i })).toHaveAccessibleDescription(
      'Enter a rate from 0 to 100.',
    );
  });

  test('with no categories, adding a product is refused and says why', async () => {
    // Every product belongs to a category, so the button would only produce a
    // form that cannot be saved.
    vi.spyOn(client, 'fetchAdminCategories').mockResolvedValue([] as never);
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(page([]) as never);

    render(<ProductsView />);

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/Add a category first/i));
    const add = screen.getByRole('button', { name: /Add a product/i });
    expect(add).toBeDisabled();
    expect(add).toHaveAccessibleDescription('Add a category first — every product belongs to one.');
  });

  test('when the catalogue does not load, adding a product points to that instead', async () => {
    vi.spyOn(client, 'fetchAdminProducts').mockRejectedValue(new Error('Could not load the catalogue.'));

    render(<ProductsView />);

    expect(await screen.findByRole('button', { name: /Add a product/i })).toHaveAccessibleDescription(
      'Could not load the catalogue.',
    );
    expect(screen.queryByText(/Add a category first/i)).not.toBeInTheDocument();
  });

  test('a retired product is still listed, marked, not hidden', async () => {
    // It is retired rather than deleted because orders reference it, so the
    // admin has to be able to see it and bring it back.
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(page([
      product({ isActive: false, offerCount: 0 }),
    ]) as never);

    render(<ProductsView />);

    // Scoped to the row: "retired" is now also a Status filter option, and an
    // assertion that matches either one would pass with the product missing.
    await waitFor(() =>
      expect(screen.getByRole('cell', { name: /· retired/i })).toBeInTheDocument(),
    );
  });

  test('specifications, a description and an HSN code are entered and sent in order', async () => {
    const save = vi.spyOn(client, 'saveProduct').mockResolvedValue(product() as never);
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(page([]) as never);

    render(<ProductsView />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Add a product/i })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /Add a product/i }));

    fireEvent.change(screen.getByLabelText('Product code'), { target: { value: 'mat-201' } });
    fireEvent.change(screen.getByLabelText('Product name'), { target: { value: 'ACC Cement' } });
    fireEvent.change(screen.getByLabelText('Brand'), { target: { value: 'acc' } });
    fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'bag' } });
    fireEvent.click(screen.getByRole('button', { name: '+ Add a specification' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Add a specification' }));
    fireEvent.change(screen.getByLabelText('Specification 1 label'), { target: { value: 'Weight' } });
    fireEvent.change(screen.getByLabelText('Specification 1 value'), { target: { value: '50 kg' } });
    fireEvent.change(screen.getByLabelText('Specification 2 label'), { target: { value: 'Grade' } });
    fireEvent.change(screen.getByLabelText('Specification 2 value'), { target: { value: 'OPC 53' } });
    // Grade first, as a buyer would want to read it.
    for (const name of ['Move specification 2 up', 'Move specification 1 down']) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('data-tip', name);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Move specification 2 up' }));
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'For slabs and columns.' } });
    fireEvent.change(screen.getByLabelText('HSN code'), { target: { value: '2523' } });
    fireEvent.click(screen.getByRole('button', { name: /Save product/i }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          specs: [
            { label: 'Grade', value: 'OPC 53' },
            { label: 'Weight', value: '50 kg' },
          ],
          description: 'For slabs and columns.',
          hsnCode: '2523',
        }),
      ),
    );
  });

  test('editing a product opens with its stored specifications, and a row can be removed', async () => {
    const save = vi.spyOn(client, 'saveProduct').mockResolvedValue(product() as never);
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(
      page([
        product({
          specs: [
            { label: 'Grade', value: 'OPC 53' },
            { label: 'Weight', value: '50 kg' },
          ],
          description: 'For slabs.',
          features: ['Quick setting'],
          hsnCode: '2523',
        }),
      ]) as never,
    );

    render(<ProductsView />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));

    expect(screen.getByLabelText('Specification 1 value')).toHaveValue('OPC 53');
    expect(screen.getByLabelText('Description')).toHaveValue('For slabs.');
    expect(screen.getByLabelText('HSN code')).toHaveValue('2523');
    expect(screen.getByLabelText('Key features')).toHaveValue('Quick setting');
    // One per line.
    fireEvent.change(screen.getByLabelText('Key features'), { target: { value: 'Quick setting\nLow heat' } });

    fireEvent.click(screen.getByRole('button', { name: 'Remove specification 2' }));
    fireEvent.click(screen.getByRole('button', { name: /Save product/i }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'p1',
          specs: [{ label: 'Grade', value: 'OPC 53' }],
          features: ['Quick setting', 'Low heat'],
          hsnCode: '2523',
        }),
      ),
    );
  });
});

describe('Sub-categories in the console', () => {
  const OPC = { slug: 'opc', categorySlug: 'cement', name: 'OPC', sortOrder: 0, isActive: true, productCount: 3 };
  const TMT = { slug: 'tmt', categorySlug: 'steel', name: 'TMT bars', sortOrder: 0, isActive: true, productCount: 1 };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(client, 'fetchAdminCategories').mockResolvedValue(CATEGORIES as never);
    vi.spyOn(client, 'fetchAdminSubcategories').mockResolvedValue([OPC, TMT]);
  });

  test('are listed under their categories with counts, and one is added inside a chosen category', async () => {
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(page([]) as never);
    const save = vi
      .spyOn(client, 'saveSubcategory')
      .mockResolvedValue({ slug: 'ppc', categorySlug: 'cement', name: 'PPC', sortOrder: 10, isActive: true });
    render(<ProductsView />);

    const manager = await screen.findByTestId('subcategory-manager');
    await waitFor(() => expect(manager).toHaveTextContent('Cement & binders: OPC (3)'));
    expect(manager).toHaveTextContent('Steel & reinforcement: TMT bars (1)');

    fireEvent.click(screen.getByRole('button', { name: 'Add a sub-category or type' }));
    fireEvent.change(screen.getByLabelText('Category of the new sub-category'), { target: { value: 'cement' } });
    fireEvent.change(screen.getByLabelText('New sub-category name'), { target: { value: 'PPC' } });
    expect(manager).toHaveTextContent('key: ppc');
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({ slug: 'ppc', categorySlug: 'cement', name: 'PPC', sortOrder: 10 }),
    );
    expect(await screen.findByText(/OPC \(3\) · PPC \(0\)/)).toBeInTheDocument();
  });

  test('a product offers only its own category\'s sub-categories, and changing category clears it', async () => {
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(page([product({ subcategory: 'opc' })]) as never);
    const save = vi.spyOn(client, 'saveProduct').mockResolvedValue(product() as never);
    render(<ProductsView />);

    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const select = screen.getByLabelText('Sub-category');
    await waitFor(() => expect(select).toHaveValue('opc'));
    expect([...select.querySelectorAll('option')].map((option) => option.textContent)).toEqual(['None', 'OPC']);

    const form = select.closest('form') as HTMLElement;
    fireEvent.change(within(form).getByLabelText('Category'), { target: { value: 'steel' } });
    expect(select).toHaveValue('');
    expect([...select.querySelectorAll('option')].map((option) => option.textContent)).toEqual(['None', 'TMT bars']);
    fireEvent.change(select, { target: { value: 'tmt' } });
    fireEvent.click(screen.getByRole('button', { name: /Save product/i }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ category: 'steel', subcategory: 'tmt' })),
    );
  });

  test('a type is added inside a sub-category, and offered only to products in it', async () => {
    const FE500 = { slug: 'fe_500', categorySlug: 'steel', parentSlug: 'tmt', name: 'Fe-500', sortOrder: 0, isActive: true, productCount: 1 };
    vi.spyOn(client, 'fetchAdminSubcategories').mockResolvedValue([OPC, TMT, FE500]);
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue(page([product({ subcategory: 'opc' })]) as never);
    const saveType = vi.spyOn(client, 'saveSubcategory').mockResolvedValue({ ...FE500, slug: 'fe_550', name: 'Fe-550', sortOrder: 10 });
    const save = vi.spyOn(client, 'saveProduct').mockResolvedValue(product() as never);
    render(<ProductsView />);

    const manager = await screen.findByTestId('subcategory-manager');
    await waitFor(() => expect(manager).toHaveTextContent('TMT bars: Fe-500 (1)'));
    fireEvent.click(screen.getByRole('button', { name: 'Add a sub-category or type' }));
    fireEvent.change(screen.getByLabelText('Category of the new sub-category'), { target: { value: 'steel' } });
    fireEvent.change(screen.getByLabelText('Sub-category of the new type'), { target: { value: 'tmt' } });
    fireEvent.change(screen.getByLabelText('New sub-category name'), { target: { value: 'Fe 550' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(saveType).toHaveBeenCalledWith({ slug: 'fe_550', categorySlug: 'steel', parentSlug: 'tmt', name: 'Fe 550', sortOrder: 10 }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const select = screen.getByLabelText('Sub-category');
    // OPC has no types here, so there is nothing to choose.
    expect(screen.queryByLabelText('Type')).toBeNull();
    const form = select.closest('form') as HTMLElement;
    fireEvent.change(within(form).getByLabelText('Category'), { target: { value: 'steel' } });
    fireEvent.change(select, { target: { value: 'tmt' } });
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'fe_500' } });
    fireEvent.click(screen.getByRole('button', { name: /Save product/i }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ subcategory: 'tmt', productType: 'fe_500' })),
    );
  });
});
