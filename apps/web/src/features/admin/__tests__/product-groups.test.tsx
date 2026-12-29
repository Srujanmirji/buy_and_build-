import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ProductGroupsView } from '../components/ProductGroupsView';
import * as client from '../admin.api';

const CATEGORIES = [{ slug: 'steel', name: 'Steel & TMT', sortOrder: 10, isActive: true }];

const product = (id: string, skuCode: string, name: string) => ({
  id,
  skuCode,
  name,
  category: 'steel',
  categoryName: 'Steel & TMT',
  brand: 'jsw',
  specification: '',
  unit: 'kg',
  gstRateBp: 1800,
  imageUrl: null,
  isQrVerified: false,
  isActive: true,
  offerCount: 0,
});
const MM8 = product('11111111-1111-4111-8111-111111111111', 'tmt-8', 'JSW TMT 8mm');
const MM10 = product('22222222-2222-4222-8222-222222222222', 'tmt-10', 'JSW TMT 10mm');

const GROUP = {
  id: '33333333-3333-4333-8333-333333333333',
  name: 'JSW Neosteel TMT Fe 550D',
  category: 'steel',
  categoryName: 'Steel & TMT',
  brand: 'jsw',
  optionNames: ['Diameter'],
  isActive: true,
  options: [{ skuId: MM8.id, skuCode: 'tmt-8', name: 'JSW TMT 8mm', values: { Diameter: '8 mm' }, isActive: true }],
};

describe('Products with options in the console', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(client, 'fetchAdminCategories').mockResolvedValue(CATEGORIES as never);
    vi.spyOn(client, 'fetchProductGroupSuggestions').mockResolvedValue([]);
  });

  test('none yet says so, and a failed load offers to try again', async () => {
    const fetchGroups = vi
      .spyOn(client, 'fetchProductGroups')
      .mockRejectedValueOnce(new Error('Could not load products with options.'))
      .mockResolvedValue([]);

    render(<ProductGroupsView />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByTestId('product-groups-empty')).toBeInTheDocument();
    expect(fetchGroups).toHaveBeenCalledTimes(2);
  });

  test('lists each product with its options', async () => {
    vi.spyOn(client, 'fetchProductGroups').mockResolvedValue([GROUP] as never);

    render(<ProductGroupsView />);

    expect(await screen.findByText('JSW Neosteel TMT Fe 550D')).toBeInTheDocument();
    expect(screen.getByText(/Diameter · 1 option/)).toBeInTheDocument();
    expect(screen.getByText('8 mm')).toBeInTheDocument();
  });

  test('existing products are found, added as options with their values, and sent together', async () => {
    vi.spyOn(client, 'fetchProductGroups').mockResolvedValue([]);
    vi.spyOn(client, 'fetchAdminProducts').mockResolvedValue({
      items: [MM8, MM10],
      total: 2,
      page: 1,
      limit: 20,
      needsBrandCount: 0,
      needsGstCount: 0,
    } as never);
    const save = vi.spyOn(client, 'saveProductGroup').mockResolvedValue(GROUP as never);

    render(<ProductGroupsView />);
    await screen.findByTestId('product-groups-empty');
    fireEvent.click(screen.getByRole('button', { name: '+ Add a product with options' }));

    const form = within(screen.getByTestId('product-group-form'));
    fireEvent.click(form.getByRole('button', { name: '+ Add an option' }));
    const remove = form.getByRole('button', { name: 'Remove option 2' });
    expect(remove).toHaveAttribute('data-tip', 'Remove option 2');
    fireEvent.click(remove);
    fireEvent.change(form.getByLabelText('Option 1 name'), { target: { value: 'Diameter' } });
    fireEvent.change(form.getByLabelText('Find a product to add as an option'), { target: { value: 'JSW TMT' } });
    fireEvent.click(await form.findByRole('button', { name: 'Add tmt-8' }));
    fireEvent.click(form.getByRole('button', { name: 'Add tmt-10' }));
    // The first product added fills in the name, brand and category.
    expect(form.getByLabelText('Name')).toHaveValue('JSW TMT 8mm');
    fireEvent.change(form.getByLabelText('Name'), { target: { value: 'JSW Neosteel TMT Fe 550D' } });
    fireEvent.change(form.getByLabelText('Diameter for tmt-8'), { target: { value: '8 mm' } });
    fireEvent.change(form.getByLabelText('Diameter for tmt-10'), { target: { value: '10 mm' } });
    fireEvent.click(form.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({
        name: 'JSW Neosteel TMT Fe 550D',
        category: 'steel',
        brand: 'jsw',
        optionNames: ['Diameter'],
        isActive: true,
        options: [
          { skuId: MM8.id, values: { Diameter: '8 mm' } },
          { skuId: MM10.id, values: { Diameter: '10 mm' } },
        ],
      }),
    );
  });

  test('renaming an option keeps the values typed under it, and the server’s refusal is shown', async () => {
    vi.spyOn(client, 'fetchProductGroups').mockResolvedValue([GROUP] as never);
    const save = vi
      .spyOn(client, 'saveProductGroup')
      .mockRejectedValue(new Error('tmt-8 is already an option of another product. Remove it there first.'));

    render(<ProductGroupsView />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit JSW Neosteel TMT Fe 550D' }));
    const form = within(screen.getByTestId('product-group-form'));
    fireEvent.change(form.getByLabelText('Option 1 name'), { target: { value: 'Size' } });
    expect(form.getByLabelText('Size for tmt-8')).toHaveValue('8 mm');
    fireEvent.click(form.getByRole('button', { name: 'Save' }));

    expect(await form.findByRole('alert')).toHaveTextContent('already an option of another product');
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ id: GROUP.id, optionNames: ['Size'], options: [{ skuId: MM8.id, values: { Size: '8 mm' } }] }),
    );
  });

  describe('suggestions from the catalogue script', () => {
    const SUGGESTION = {
      id: '44444444-4444-4444-8444-444444444444',
      name: 'JSW TMT',
      category: 'steel',
      categoryName: 'Steel & TMT',
      brand: 'jsw',
      optionNames: ['Diameter'],
      createdAt: '2026-12-17T10:00:00.000Z',
      options: [
        { skuId: MM8.id, skuCode: 'tmt-8', name: 'JSW TMT 8mm', values: { Diameter: '8 mm' }, isGrouped: false },
        { skuId: MM10.id, skuCode: 'tmt-10', name: 'JSW TMT 10mm', values: { Diameter: '10 mm' }, isGrouped: true },
      ],
    };

    test('waiting ones are listed, with a warning for a product already grouped elsewhere', async () => {
      vi.spyOn(client, 'fetchProductGroups').mockResolvedValue([]);
      vi.spyOn(client, 'fetchProductGroupSuggestions').mockResolvedValue([SUGGESTION]);
      render(<ProductGroupsView />);

      const panel = await screen.findByTestId('group-suggestions');
      expect(await within(panel).findByText('JSW TMT')).toBeInTheDocument();
      expect(panel).toHaveTextContent('Suggested for review (1)');
      expect(panel).toHaveTextContent('8 mm · 10 mm');
      expect(panel).toHaveTextContent('Already an option elsewhere: tmt-10');
    });

    test('none waiting says so; a failed load offers to try again without hiding the groups', async () => {
      vi.spyOn(client, 'fetchProductGroups').mockResolvedValue([GROUP] as never);
      vi.spyOn(client, 'fetchProductGroupSuggestions')
        .mockRejectedValueOnce(new Error('Could not load the suggestions.'))
        .mockResolvedValue([]);
      render(<ProductGroupsView />);

      const panel = await screen.findByTestId('group-suggestions');
      fireEvent.click(await within(panel).findByRole('button', { name: 'Try again' }));
      expect(await within(panel).findByTestId('group-suggestions-empty')).toBeInTheDocument();
      expect(screen.getByText('JSW Neosteel TMT Fe 550D')).toBeInTheDocument();
    });

    test('review opens it in the form; Approve saves it with its suggestion, and it leaves the list', async () => {
      vi.spyOn(client, 'fetchProductGroups').mockResolvedValue([]);
      vi.spyOn(client, 'fetchProductGroupSuggestions').mockResolvedValue([{ ...SUGGESTION, options: [SUGGESTION.options[0]!] }]);
      const save = vi.spyOn(client, 'saveProductGroup').mockResolvedValue({ ...GROUP, name: 'JSW Neosteel' } as never);
      render(<ProductGroupsView />);

      fireEvent.click(await screen.findByRole('button', { name: 'Review JSW TMT' }));
      const form = screen.getByTestId('product-group-form');
      fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'JSW Neosteel' } });
      fireEvent.click(within(form).getByRole('button', { name: 'Approve' }));

      await waitFor(() =>
        expect(save).toHaveBeenCalledWith(
          expect.objectContaining({ suggestionId: SUGGESTION.id, name: 'JSW Neosteel', optionNames: ['Diameter'] }),
        ),
      );
      expect(await screen.findByTestId('group-suggestions-empty')).toBeInTheDocument();
      expect(screen.getByText('JSW Neosteel')).toBeInTheDocument();
    });

    test('dismiss asks first, then removes it', async () => {
      vi.spyOn(client, 'fetchProductGroups').mockResolvedValue([]);
      vi.spyOn(client, 'fetchProductGroupSuggestions').mockResolvedValue([SUGGESTION]);
      const dismiss = vi.spyOn(client, 'dismissProductGroupSuggestion').mockResolvedValue();
      render(<ProductGroupsView />);

      fireEvent.click(await screen.findByRole('button', { name: 'Dismiss JSW TMT' }));
      expect(dismiss).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Yes, dismiss' }));

      await waitFor(() => expect(dismiss).toHaveBeenCalledWith(SUGGESTION.id));
      expect(await screen.findByTestId('group-suggestions-empty')).toBeInTheDocument();
    });
  });
});
