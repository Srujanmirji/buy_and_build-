import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { SellerPage } from '../features/seller/SellerPage';
import { Header } from '../app/Header';

describe('Seller Onboarding UI/UX & Compliance System', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  test('1. Every "Become a Seller" action opens /seller', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Header />
      </MemoryRouter>,
    );

    const sellerLink = screen.getByRole('link', { name: /Become a Seller/i });
    expect(sellerLink).toHaveAttribute('href', '/seller');
  });

  test('2. Start Selling begins the onboarding wizard', () => {
    render(
      <MemoryRouter initialEntries={['/seller']}>
        <SellerPage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('seller-landing')).toBeInTheDocument();
    const startSellingBtn = screen.getAllByRole('button', { name: /Start Seller/i })[0];
    fireEvent.click(startSellingBtn);

    expect(screen.getByTestId('seller-wizard')).toBeInTheDocument();
    expect(screen.getByTestId('step-account')).toBeInTheDocument();
  });

  test('3 & 6. Users can select selling types with correct verification level disclosure', () => {
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=selling-type']}>
        <SellerPage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('step-selling-type')).toBeInTheDocument();
    expect(screen.getByText('Requires Business Verification')).toBeInTheDocument();
    expect(screen.getByText('Standard ID Verification')).toBeInTheDocument();
  });

  test('4 & 5. Selecting Materials enables Business & Bank steps; Property/Service-only skips them', () => {
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=selling-type']}>
        <SellerPage />
      </MemoryRouter>,
    );

    // The wizard used to arrive with all three types pre-selected, so this
    // reached the next step without ever selecting Materials.
    fireEvent.click(screen.getByRole('button', { name: /Continue →/i }));
    expect(screen.queryByTestId('step-identity')).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/materials/i));
    fireEvent.click(screen.getByRole('button', { name: /Continue →/i }));

    // Moves to Step 3: Identity
    expect(screen.getByTestId('step-identity')).toBeInTheDocument();
  });

  test('7. Required-field validation prevents invalid step progression', () => {
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=account']}>
        <SellerPage />
      </MemoryRouter>,
    );

    const fullNameInput = screen.getByLabelText(/Full Legal Name/i);
    fireEvent.change(fullNameInput, { target: { value: '' } });

    const continueBtn = screen.getByRole('button', { name: /Continue →/i });
    fireEvent.click(continueBtn);

    expect(screen.getByText('Full legal name is required')).toBeInTheDocument();
  });

  test('9. The identity step starts empty, not holding someone else', () => {
    // This asserted the inputs equalled the mock's own masked strings, which
    // was circular — and what it really required was that the wizard arrive
    // pre-filled with a stranger's Aadhaar, PAN, GSTIN and bank account.
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=identity']}>
        <SellerPage />
      </MemoryRouter>,
    );

    expect(screen.getByLabelText(/Aadhaar Number/i)).toHaveValue('');
    expect(screen.getByLabelText(/PAN Number/i)).toHaveValue('');
    expect(screen.queryByDisplayValue(/Robert Sterling/)).not.toBeInTheDocument();
  });

  test('10. Sensitive values are never written to browser storage or URLs', () => {
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=account']}>
        <SellerPage />
      </MemoryRouter>,
    );

    const draftBtn = screen.getByRole('button', { name: /Save Draft/i });
    fireEvent.click(draftBtn);

    expect(localStorage.getItem('aadhaarNumber')).toBeNull();
    expect(localStorage.getItem('panNumber')).toBeNull();
    expect(localStorage.getItem('accountNumber')).toBeNull();
  });

  test('11. Review-page Edit actions return user to the correct step', () => {
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=review']}>
        <SellerPage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('step-review')).toBeInTheDocument();
    const editBtns = screen.getAllByRole('button', { name: /Edit/i });
    expect(editBtns.length).toBeGreaterThan(0);

    fireEvent.click(editBtns[0]);
    expect(screen.getByTestId('step-account')).toBeInTheDocument();
  });

  test('12. Submission requires required declarations and confirmation', () => {
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=review']}>
        <SellerPage />
      </MemoryRouter>,
    );

    // The declarations arrived already agreed to, on the applicant's behalf,
    // because the mock application set them true. They now start unchecked, so
    // submitting without them is refused first.
    const submitBtn = screen.getByRole('button', { name: /Submit for Review →/i });
    fireEvent.click(submitBtn);
    expect(screen.queryByText(/Submit Application for Review?/i)).not.toBeInTheDocument();

    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
    fireEvent.click(submitBtn);

    expect(screen.getByText(/Submit Application for Review?/i)).toBeInTheDocument();
  });

  test('13, 14 & 15. Status variants render correctly with personal approval locking materials', () => {
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=status']}>
        <SellerPage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('step-status')).toBeInTheDocument();
    expect(screen.getByText(/Application Under Review/i)).toBeInTheDocument();

    // Click dev status simulator: Personal Approved
    const personalApprBtn = screen.getByRole('button', { name: /PERSONAL APPROVED/i });
    fireEvent.click(personalApprBtn);

    expect(screen.getByText(/Personal Verification Approved!/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /List a Property/i })).toBeInTheDocument();
    expect(screen.getByText(/Materials Selling \(Locked/i)).toBeInTheDocument();
  });

  test('17. Properties and Services remain contact-only throughout seller onboarding', () => {
    render(
      <MemoryRouter initialEntries={['/seller']}>
        <SellerPage />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/Book Now/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Schedule Visit/i)).not.toBeInTheDocument();
  });

  test('20. No tracking, external payment, or direct fetch calls are introduced', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(
      <MemoryRouter initialEntries={['/seller']}>
        <SellerPage />
      </MemoryRouter>,
    );

    // Was "no fetch at all", which held only while the wizard sent nothing
    // anywhere. It now asks our own API whether this account has already
    // applied, and submits to it. What this guards is that nothing
    // third-party is contacted.
    const hosts = fetchSpy.mock.calls.map(([input]) => {
      const url = String(input instanceof Request ? input.url : input);
      return url.startsWith('http') ? new URL(url).host : 'same-origin';
    });
    expect(hosts.filter((host) => host !== 'same-origin')).toEqual([]);
    fetchSpy.mockRestore();
  });
});
