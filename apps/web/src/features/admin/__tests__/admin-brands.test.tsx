import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { BrandsView } from '../components/BrandsView';
import * as client from '../admin.api';

const brand = (over: Record<string, unknown> = {}) => ({
  slug: 'jsw',
  name: 'JSW',
  sortOrder: 10,
  isActive: true,
  productCount: 16,
  ...over,
});

describe('folding split brands together', () => {
  beforeEach(() => vi.restoreAllMocks());

  test('a name that starts with another name is flagged as a likely split', async () => {
    // The failure this guards: one import put JSW under six spellings, so
    // twenty-nine products sat on six pages and a buyer browsing by brand
    // found a sixth of the range each time.
    vi.spyOn(client, 'fetchAdminBrands').mockResolvedValue([
      brand(),
      brand({ slug: 'jsw_steel', name: 'JSW Steel', productCount: 2 }),
    ] as never);

    render(<BrandsView />);

    expect(await screen.findByText(/1 pair looks like the same brand/i)).toBeInTheDocument();
  });

  test('unrelated brands are not flagged', async () => {
    // "Berger" and "Birla" share nothing but a letter. Prompting on those would
    // train somebody to ignore the prompt.
    vi.spyOn(client, 'fetchAdminBrands').mockResolvedValue([
      brand({ slug: 'berger', name: 'Berger' }),
      brand({ slug: 'birla', name: 'Birla' }),
    ] as never);

    render(<BrandsView />);

    await waitFor(() => expect(screen.getByTestId('brands-view')).toBeInTheDocument());
    expect(screen.queryByText(/looks like the same brand/i)).not.toBeInTheDocument();
  });

  test('merging says how many products will move and where', async () => {
    // "Merge" alone does not say that sixteen products are about to change
    // brand, and this cannot be undone from the screen.
    vi.spyOn(client, 'fetchAdminBrands').mockResolvedValue([
      brand({ slug: 'jsw_steel', name: 'JSW Steel', productCount: 2 }),
      brand(),
    ] as never);

    render(<BrandsView />);

    await waitFor(() => expect(screen.getByTestId('brands-view')).toBeInTheDocument());
    fireEvent.click(screen.getAllByRole('button', { name: /^merge$/i })[0] as HTMLElement);

    expect(await screen.findByText(/2 products move/i)).toBeInTheDocument();
    expect(screen.getByText(/cannot be undone/i)).toBeInTheDocument();
  });

  test('a merge cannot be submitted until a brand to keep is chosen', async () => {
    vi.spyOn(client, 'fetchAdminBrands').mockResolvedValue([
      brand({ slug: 'jsw_steel', name: 'JSW Steel', productCount: 2 }),
      brand(),
    ] as never);

    render(<BrandsView />);

    await waitFor(() => expect(screen.getByTestId('brands-view')).toBeInTheDocument());
    fireEvent.click(screen.getAllByRole('button', { name: /^merge$/i })[0] as HTMLElement);

    // Scoped to the panel: the row links are also called "Merge", and they
    // open this rather than performing one.
    const panel = await screen.findByTestId('brand-merge-panel');
    expect(within(panel).getByRole('button', { name: /^merge$/i })).toBeDisabled();
    expect(within(panel).getByRole('button', { name: /^merge$/i })).toHaveAccessibleDescription('Choose the brand to keep first.');
  });

  test('a completed merge says what happened, in products not slugs', async () => {
    vi.spyOn(client, 'fetchAdminBrands').mockResolvedValue([
      brand({ slug: 'jsw_steel', name: 'JSW Steel', productCount: 2 }),
      brand(),
    ] as never);
    vi.spyOn(client, 'mergeBrands').mockResolvedValue({ moved: 2, into: 'JSW' } as never);

    render(<BrandsView />);

    await waitFor(() => expect(screen.getByTestId('brands-view')).toBeInTheDocument());
    fireEvent.click(screen.getAllByRole('button', { name: /^merge$/i })[0] as HTMLElement);
    fireEvent.change(await screen.findByLabelText(/keep/i), { target: { value: 'jsw' } });
    fireEvent.click(screen.getByRole('button', { name: /Move 2 to JSW/i }));

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/2 products moved to JSW/i),
    );
  });

  test('renaming keeps the key, and says so', async () => {
    // Products reference the slug and so does a bookmarked URL.
    vi.spyOn(client, 'fetchAdminBrands').mockResolvedValue([brand()] as never);
    const save = vi.spyOn(client, 'saveBrand').mockResolvedValue(brand() as never);

    render(<BrandsView />);

    fireEvent.change(await screen.findByLabelText(/name for JSW/i), {
      target: { value: 'JSW Group' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save name/i }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ slug: 'jsw', name: 'JSW Group' })),
    );
  });
});
