import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render as bareRender, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { SubcategorySuggestionsView } from '../components/SubcategorySuggestionsView';
import * as client from '../admin.api';

const render = (ui: React.ReactElement) => bareRender(ui, { wrapper: MemoryRouter });

const SHOWER = {
  id: '11111111-1111-4111-8111-111111111111',
  skuId: '21111111-1111-4111-8111-111111111111',
  skuCode: 'kb-shower',
  name: 'Jaquar Overhead Shower',
  currentCategory: 'kitchen_bath',
  currentCategoryName: 'Kitchen & Bath',
  category: 'plumbing',
  categoryName: 'Sanitary & Plumbing',
  subcategory: 'shower_bath_fittings',
  subcategoryName: 'Shower & Bath Fittings',
  matched: 'Shower',
};
const PPC = {
  ...SHOWER,
  id: '33333333-3333-4333-8333-333333333333',
  skuCode: 'cem-ppc',
  name: 'Ambuja PPC Cement',
  currentCategory: 'cement',
  currentCategoryName: 'Cement',
  category: 'cement',
  categoryName: 'Cement',
  subcategory: 'ppc',
  subcategoryName: 'Portland Pozzolana Cement (PPC)',
  matched: 'PPC',
};
const page = (items: unknown[]) => ({ items, total: items.length, page: 1, limit: 100 }) as never;

describe('Sorting products into sub-categories', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(client, 'fetchAdminCategories').mockResolvedValue([
      { slug: 'cement', name: 'Cement', sortOrder: 30, isActive: true },
    ]);
  });

  test('each suggestion says where it goes and why, and a move to another category stands out', async () => {
    vi.spyOn(client, 'fetchSubcategorySuggestions').mockResolvedValue(page([SHOWER, PPC]));
    render(<SubcategorySuggestionsView />);

    const shower = (await screen.findByText('Jaquar Overhead Shower')).closest('tr') as HTMLElement;
    expect(shower).toHaveTextContent('Kitchen & Bath');
    expect(shower).toHaveTextContent('Moves to Sanitary & Plumbing');
    expect(shower).toHaveTextContent('Shower & Bath Fittings');
    expect(shower).toHaveTextContent('“Shower”');
    const ppc = screen.getByText('Ambuja PPC Cement').closest('tr') as HTMLElement;
    expect(ppc).not.toHaveTextContent('Moves to');
  });

  test('ticked ones are approved together, and the list reloads', async () => {
    const fetch = vi.spyOn(client, 'fetchSubcategorySuggestions').mockResolvedValueOnce(page([SHOWER, PPC])).mockResolvedValue(page([PPC]));
    const decide = vi.spyOn(client, 'decideSubcategorySuggestions').mockResolvedValue(1);
    render(<SubcategorySuggestionsView />);

    const tick = await screen.findByRole('checkbox', { name: 'Tick Jaquar Overhead Shower' });
    expect(screen.getByRole('button', { name: 'Approve' })).toHaveAccessibleDescription(/Tick the suggestions/);
    fireEvent.click(tick);
    fireEvent.click(screen.getByRole('button', { name: /Approve 1/ }));

    await waitFor(() => expect(decide).toHaveBeenCalledWith([SHOWER.id], 'approve'));
    expect(await screen.findByText('1 approved.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Jaquar Overhead Shower')).toBeNull());
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test('tick the whole page and dismiss; filter by the category products are in now', async () => {
    const fetch = vi.spyOn(client, 'fetchSubcategorySuggestions').mockResolvedValue(page([SHOWER, PPC]));
    const decide = vi.spyOn(client, 'decideSubcategorySuggestions').mockResolvedValue(2);
    render(<SubcategorySuggestionsView />);

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Tick every suggestion on this page' }));
    fireEvent.click(screen.getByRole('button', { name: /Dismiss 2/ }));
    await waitFor(() => expect(decide).toHaveBeenCalledWith([SHOWER.id, PPC.id], 'dismiss'));

    fireEvent.change(await screen.findByRole('combobox', { name: 'Filter by current category' }), { target: { value: 'cement' } });
    await waitFor(() => expect(fetch).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'cement', page: 1 })));
  });

  test('says when nothing is waiting, and offers to try again when loading fails', async () => {
    vi.spyOn(client, 'fetchSubcategorySuggestions')
      .mockRejectedValueOnce(new Error('Could not load the suggestions.'))
      .mockResolvedValue(page([]));
    render(<SubcategorySuggestionsView />);

    const alert = await screen.findByRole('alert');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('subcategory-suggestions-empty')).toBeInTheDocument();
  });
});
