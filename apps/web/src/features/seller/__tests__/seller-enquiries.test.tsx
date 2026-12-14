import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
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
    vi.spyOn(client, 'fetchSellerEnquiries').mockResolvedValue(page([enquiry()]));
    const save = vi.spyOn(client, 'setSellerEnquiryStatus').mockResolvedValue(enquiry({ status: 'called' }));
    renderPage();

    const card = await screen.findByRole('article', { name: 'Enquiry from Asha Patil' });
    fireEvent.click(within(card).getByRole('button', { name: 'Mark called' }));

    expect(save).toHaveBeenCalledWith('enq-1', 'called');
    expect(await within(card).findByText('Called')).toBeInTheDocument();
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
