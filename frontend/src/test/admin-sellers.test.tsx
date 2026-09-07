import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { SellersView } from '../features/admin/components/SellersView';
import * as client from '../features/admin/admin.client';

const seller = (over: Record<string, unknown> = {}) => ({
  id: 'seller-1',
  businessName: 'Dharwad Traders',
  gstin: '29AAAAA0000A1Z5',
  status: 'active' as const,
  commissionBp: 250,
  pincodeCount: 3,
  offerCount: 4,
  canSell: true,
  createdAt: '2026-08-27T10:00:00Z',
  ...over,
});

describe('Sellers in the console', () => {
  beforeEach(() => vi.restoreAllMocks());

  test('an empty list says nobody has been approved, not that something broke', async () => {
    vi.spyOn(client, 'fetchSellers').mockResolvedValue([]);

    render(<SellersView />);

    await waitFor(() => expect(screen.getByTestId('sellers-empty')).toBeInTheDocument());
    expect(screen.getByText(/Approving a seller application/i)).toBeInTheDocument();
  });

  test.each([
    ['a missing rate', { commissionBp: null, canSell: false }, /Needs a commission rate/i],
    ['nowhere to deliver', { pincodeCount: 0, canSell: false }, /Delivers nowhere/i],
    ['suspension', { status: 'suspended', canSell: false }, /Suspended/i],
    ['nothing wrong', {}, /Trading/i],
  ])('tells %s apart from the others', async (_label, over, expected) => {
    // Three silences look identical from outside and need three different
    // actions, so the console has to say which one it is.
    vi.spyOn(client, 'fetchSellers').mockResolvedValue([seller(over)] as never);

    render(<SellersView />);

    await waitFor(() => expect(screen.getByText(expected)).toBeInTheDocument());
  });

  test('a rate is entered as a percent and sent as basis points', async () => {
    const save = vi.spyOn(client, 'setSellerCommission').mockResolvedValue(seller() as never);
    vi.spyOn(client, 'fetchSellers').mockResolvedValue([seller({ commissionBp: null })] as never);

    render(<SellersView />);
    await waitFor(() => expect(screen.getByLabelText(/Commission for/i)).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/Commission for/i), { target: { value: '2.5' } });
    fireEvent.click(screen.getByRole('button', { name: /Save rate/i }));

    await waitFor(() => expect(save).toHaveBeenCalledWith('seller-1', 250));
  });

  test('a rate finer than basis points is refused before it is sent', async () => {
    // 2.505% cannot be stored, so it would be silently rounded into a number
    // the admin never agreed to and every future sale would use it.
    const save = vi.spyOn(client, 'setSellerCommission').mockResolvedValue(seller() as never);
    vi.spyOn(client, 'fetchSellers').mockResolvedValue([seller()] as never);

    render(<SellersView />);
    await waitFor(() => expect(screen.getByLabelText(/Commission for/i)).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/Commission for/i), { target: { value: '2.505' } });
    fireEvent.click(screen.getByRole('button', { name: /Save rate/i }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/two decimal places/i));
    expect(save).not.toHaveBeenCalled();
  });

  test('a rate over 100% is refused', async () => {
    const save = vi.spyOn(client, 'setSellerCommission').mockResolvedValue(seller() as never);
    vi.spyOn(client, 'fetchSellers').mockResolvedValue([seller()] as never);

    render(<SellersView />);
    await waitFor(() => expect(screen.getByLabelText(/Commission for/i)).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/Commission for/i), { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: /Save rate/i }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/between 0% and 100%/i));
    expect(save).not.toHaveBeenCalled();
  });

  test('free is a rate, not a missing one', async () => {
    const save = vi.spyOn(client, 'setSellerCommission').mockResolvedValue(seller() as never);
    vi.spyOn(client, 'fetchSellers').mockResolvedValue([seller({ commissionBp: null })] as never);

    render(<SellersView />);
    await waitFor(() => expect(screen.getByLabelText(/Commission for/i)).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/Commission for/i), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /Save rate/i }));

    await waitFor(() => expect(save).toHaveBeenCalledWith('seller-1', 0));
  });
});
