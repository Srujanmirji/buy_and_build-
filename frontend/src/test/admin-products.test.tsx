import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { ProductsView } from '../features/admin/components/ProductsView';
import * as client from '../features/admin/admin.client';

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

describe('The product list in the console', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(client, 'fetchAdminCategories').mockResolvedValue(CATEGORIES as never);
  });

  test('an empty catalogue says so rather than looking broken', async () => {
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue([]);

    render(<ProductsView />);

    await waitFor(() => expect(screen.getByTestId('products-empty')).toBeInTheDocument());
  });

  test('shows how many sellers price each product, before it can be retired', async () => {
    // Retiring a product takes every live offer on it off sale. That is worth
    // seeing before the decision rather than discovering after.
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue([product()] as never);

    render(<ProductsView />);

    await waitFor(() => expect(screen.getByText('mat-101')).toBeInTheDocument());
    expect(screen.getByText('28%')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  test('GST is typed as a percentage and sent as basis points', async () => {
    // 2800 in a box labelled GST invites someone to type 28, which the API
    // accepts as 0.28% — a real rate, and not the one meant.
    const save = vi.spyOn(client, 'saveProduct').mockResolvedValue(product() as never);
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue([]);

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

  test('a GST rate finer than basis points is refused before it is sent', async () => {
    const save = vi.spyOn(client, 'saveProduct').mockResolvedValue(product() as never);
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue([]);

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
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue([]);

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

  test('with no categories, adding a product is refused and says why', async () => {
    // Every product belongs to a category, so the button would only produce a
    // form that cannot be saved.
    vi.spyOn(client, 'fetchAdminCategories').mockResolvedValue([]);
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue([]);

    render(<ProductsView />);

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/Add a category first/i));
    expect(screen.getByRole('button', { name: /Add a product/i })).toBeDisabled();
  });

  test('a retired product is still listed, marked, not hidden', async () => {
    // It is retired rather than deleted because orders reference it, so the
    // admin has to be able to see it and bring it back.
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue([
      product({ isActive: false, offerCount: 0 }),
    ] as never);

    render(<ProductsView />);

    await waitFor(() => expect(screen.getByText(/retired/i)).toBeInTheDocument());
  });
});
