import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render as bareRender, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { SellersView } from '../components/SellersView';
import * as client from '../admin.api';

const render = (ui: React.ReactElement) => bareRender(ui, { wrapper: MemoryRouter });

const ordering = vi.hoisted(() => ({ on: true }));
vi.mock('../../../shared/lib/materials-ordering', () => ({
  get MATERIALS_ORDERING() {
    return ordering.on;
  },
}));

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
  newEnquiryCount: 0,
  oldestNewEnquiryAt: null,
  ...over,
});

describe('Sellers in the console', () => {
  beforeEach(() => {
    ordering.on = true;
    vi.restoreAllMocks();
  });

  test('while buyers only enquire, an approved shop is live without a rate', async () => {
    ordering.on = false;
    vi.spyOn(client, 'fetchSellers').mockResolvedValue([
      seller({ commissionBp: null }),
      seller({ id: 'seller-2', businessName: 'Nowhere Stores', commissionBp: null, pincodeCount: 0 }),
    ] as never);

    render(<SellersView />);

    expect(await screen.findByText('Live', { selector: 'span' })).toBeInTheDocument();
    expect(screen.queryByText(/Needs a commission rate/i)).toBeNull();
    // Still there for the first test orders, and said to do nothing yet.
    expect(screen.getAllByText(/Only needed for online orders/i)).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Live' }));
    expect(screen.getByText('Dharwad Traders')).toBeInTheDocument();
    expect(screen.queryByText('Nowhere Stores')).toBeNull();
  });

  test('the shops with no rate can be listed before ordering opens', async () => {
    ordering.on = false;
    vi.spyOn(client, 'fetchSellers').mockResolvedValue([
      seller({ commissionBp: null }),
      seller({ id: 'seller-2', businessName: 'Has A Rate' }),
    ] as never);

    render(<SellersView />);
    fireEvent.click(await screen.findByRole('button', { name: 'Missing rate' }));

    expect(screen.getByText('Dharwad Traders')).toBeInTheDocument();
    expect(screen.queryByText('Has A Rate')).toBeNull();
  });

  test('saving the last missing rate says none is left, and so does a search that finds nobody', async () => {
    vi.spyOn(client, 'fetchSellers').mockResolvedValue([seller({ commissionBp: null })] as never);
    vi.spyOn(client, 'setSellerCommission').mockResolvedValue(undefined as never);

    render(<SellersView />);
    fireEvent.click(await screen.findByRole('button', { name: 'Missing rate' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Commission for Dharwad Traders' }), {
      target: { value: '2.5' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save rate' }));

    expect(await screen.findByText('Every shop has a commission rate.')).toHaveAttribute('role', 'status');

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search sellers' }), { target: { value: 'nobody' } });
    expect(screen.getByRole('status')).toHaveTextContent('No seller matches.');
  });

  test('shops with buyers waiting come first, longest wait at the top, with a number to ring', async () => {
    vi.spyOn(client, 'fetchSellers').mockResolvedValue([
      seller({ id: 's-1', businessName: 'Nobody Waiting' }),
      seller({
        id: 's-2',
        businessName: 'One Waiting',
        newEnquiryCount: 1,
        oldestNewEnquiryAt: '2026-12-21T10:00:00Z',
        ownerPhone: '+919800000902',
      }),
      seller({
        id: 's-3',
        businessName: 'Waiting Longest',
        newEnquiryCount: 3,
        oldestNewEnquiryAt: '2026-12-18T10:00:00Z',
      }),
    ] as never);

    render(<SellersView />);

    const rows = await screen.findAllByRole('listitem');
    expect(rows.map((row) => row.querySelector('p')?.textContent)).toEqual([
      'Waiting Longest',
      'One Waiting',
      'Nobody Waiting',
    ]);
    expect(rows[0]).toHaveTextContent('3 buyer enquiries waiting, oldest from 18 Dec 2026');
    expect(rows[1]).toHaveTextContent('1 buyer enquiry waiting, oldest from 21 Dec 2026');
    expect(rows[2]).not.toHaveTextContent('waiting,');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Call One Waiting on +91 98000 00902' })).toHaveAttribute(
      'href',
      'tel:+919800000902',
    );
  });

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
