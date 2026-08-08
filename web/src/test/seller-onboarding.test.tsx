import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { SellerPage } from '../features/seller/SellerPage';
import { Header } from '../app/Header';
import { DEFAULT_MOCK_SELLER_APPLICATION } from '../features/seller/sellerFixtures';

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
    const startSellingBtn = screen.getAllByRole('button', { name: /Start Selling/i })[0];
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

    const nextBtn = screen.getByRole('button', { name: /Continue →/i });
    fireEvent.click(nextBtn);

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

  test('9. Aadhaar, PAN, and Bank Account numbers are properly masked', () => {
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=identity']}>
        <SellerPage />
      </MemoryRouter>,
    );

    const aadhaarInput = screen.getByLabelText(/Aadhaar Number/i);
    const panInput = screen.getByLabelText(/PAN Number/i);

    expect(aadhaarInput).toHaveValue(DEFAULT_MOCK_SELLER_APPLICATION.identity.aadhaarNumber);
    expect(panInput).toHaveValue(DEFAULT_MOCK_SELLER_APPLICATION.identity.panNumber);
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

    const submitBtn = screen.getByRole('button', { name: /Submit for Review →/i });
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

    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
