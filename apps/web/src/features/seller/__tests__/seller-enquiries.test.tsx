import { describe, test, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { SellerEnquiry, SellerEnquiryPage } from '@buybuild/contracts/types';
import { SellerEnquiriesPage } from '../routes/SellerEnquiriesPage';
import { setSession } from '../../../shared/stores/session.store';
import * as client from '../seller.api';

const enquiry = (over: Partial<SellerEnquiry> = {}): SellerEnquiry => ({
  id: 'enq-1',
  createdAt: '2026-12-14T05:30:00.000Z',
  status: 'new',
  skuCode: 'CEM-1',
  productName: 'OPC 53 Cement',
  unit: 'bag',
  quantity: 50,
  pincode: '580020',
  message: 'Need it this week',
  buyerName: 'Asha Patil',
  buyerPhone: '+919845012345',
  ...over,
});

const page = (items: SellerEnquiry[], over: Partial<SellerEnquiryPage> = {}): SellerEnquiryPage => ({
  items,
  total: items.length,
  page: 1,
  limit: 20,
  newCount: items.filter((item) => item.status === 'new').length,
  ...over,
});

function Where() {
  return <p data-testid="where">{useLocation().search}</p>;
}

function renderPage(url = '/seller/enquiries') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/seller/enquiries"
          element={
            <>
              <SellerEnquiriesPage />
              <Where />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("A seller's enquiries", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    setSession({ id: 'u1', name: 'Ravi', isOnboarded: true } as never, 'buyer');
  });

  test('shows a loading skeleton first', () => {
    vi.spyOn(client, 'fetchSellerEnquiries').mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByRole('status', { name: 'Loading enquiries' })).toBeInTheDocument();
  });

  test('shows who asked, about what, and their number to call', async () => {
    vi.spyOn(client, 'fetchSellerEnquiries').mockResolvedValue(page([enquiry()]));
    renderPage();

    const card = await screen.findByRole('article', { name: 'Enquiry from Asha Patil' });
    expect(within(card).getByText('OPC 53 Cement')).toBeInTheDocument();
    expect(within(card).getByText(/50 bag/)).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: '+91 98450 12345' })).toHaveAttribute('href', 'tel:+919845012345');
    expect(screen.getByText('1 waiting for a call.')).toBeInTheDocument();
  });

  test('marks an enquiry called', async () => {
    // The waiting count is read again after marking, so the second answer is the server's new one.
    vi.spyOn(client, 'fetchSellerEnquiries')
      .mockResolvedValueOnce(page([enquiry()]))
      .mockResolvedValue(page([enquiry({ status: 'called' })]));
    const save = vi.spyOn(client, 'setSellerEnquiryStatus').mockResolvedValue(enquiry({ status: 'called' }));
    renderPage();

    const card = await screen.findByRole('article', { name: 'Enquiry from Asha Patil' });
    fireEvent.click(within(card).getByRole('button', { name: 'Mark called' }));

    expect(save).toHaveBeenCalledWith('enq-1', 'called');
    expect(await within(card).findByText('Called')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(/waiting for a call/)).not.toBeInTheDocument());
  });

  test('shows a send of three products as one card, and marks all of it at once', async () => {
    const send = (status: SellerEnquiry['status']) => [
      enquiry({ status }),
      enquiry({ status, id: 'enq-2', productName: 'TMT 12 mm', unit: 'kg', quantity: 200 }),
      enquiry({ status, id: 'enq-3', productName: 'River sand', unit: 'ton', quantity: null }),
    ];
    // Another buyer who sent in the same instant stays a card of their own.
    const other = enquiry({ id: 'enq-4', buyerName: 'Imran Shaikh', buyerPhone: '+919845054321' });
    vi.spyOn(client, 'fetchSellerEnquiries')
      .mockResolvedValueOnce(page([...send('new'), other], { newCount: 2 }))
      .mockResolvedValue(page([...send('called'), other], { newCount: 1 }));
    const save = vi.spyOn(client, 'setSellerEnquiryStatus').mockResolvedValue(send('called')[0]!);
    renderPage();

    const card = await screen.findByRole('article', { name: 'Enquiry from Asha Patil' });
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(within(card).getByText('3 products')).toBeInTheDocument();
    expect(within(card).getAllByRole('listitem').map((line) => line.textContent)).toEqual([
      'OPC 53 Cement · 50 bag',
      'TMT 12 mm · 200 kg',
      'River sand',
    ]);
    fireEvent.click(within(card).getByRole('button', { name: 'Mark called' }));

    expect(await screen.findByText('1 waiting for a call.')).toBeInTheDocument();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith('enq-1', 'called');
    expect(within(card).getByText('Called')).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Mark called' })).not.toBeInTheDocument();
  });

  test('keeps the latest waiting count when an earlier answer arrives last', async () => {
    const other = enquiry({ id: 'enq-2', createdAt: '2026-12-14T06:30:00.000Z', buyerName: 'Imran Shaikh' });
    const called = page([enquiry({ status: 'called' }), { ...other, status: 'called' }]);
    let answerFirst: (found: SellerEnquiryPage) => void = () => undefined;
    vi.spyOn(client, 'fetchSellerEnquiries')
      .mockResolvedValueOnce(page([enquiry(), other]))
      .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
      .mockResolvedValue(called);
    vi.spyOn(client, 'setSellerEnquiryStatus').mockResolvedValue(enquiry({ status: 'called' }));
    renderPage();

    for (const name of ['Asha Patil', 'Imran Shaikh']) {
      const card = await screen.findByRole('article', { name: `Enquiry from ${name}` });
      fireEvent.click(within(card).getByRole('button', { name: 'Mark called' }));
      await within(card).findByText('Called');
    }
    await waitFor(() => expect(screen.queryByText(/waiting for a call/)).not.toBeInTheDocument());
    await act(async () => answerFirst(page([enquiry({ status: 'called' }), other])));
    expect(screen.queryByText(/waiting for a call/)).not.toBeInTheDocument();
  });

  test('filters by status in the URL', async () => {
    const load = vi.spyOn(client, 'fetchSellerEnquiries').mockResolvedValue(page([]));
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Called' }));

    expect(screen.getByTestId('where')).toHaveTextContent('?status=called');
    expect(load).toHaveBeenLastCalledWith({ status: 'called', page: 1, limit: 20 });
    expect(await screen.findByText('Nothing marked called')).toBeInTheDocument();
  });

  test('says so, with a retry, when the list fails', async () => {
    vi.spyOn(client, 'fetchSellerEnquiries').mockRejectedValue(new Error('Could not load your enquiries.'));
    renderPage();

    expect(await screen.findByTestId('seller-enquiries-error')).toHaveTextContent('Could not load your enquiries.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
