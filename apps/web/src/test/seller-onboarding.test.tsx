import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { SellerPage } from '../features/seller/routes/SellerPage';
import { Header } from '../app/layouts/Header';
import { clearSession, setSession } from '../shared/stores/session.store';
import * as sellerClient from '../features/seller/seller.api';

describe('Seller Onboarding UI/UX & Compliance System', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  test('1. The seller menu link opens /seller', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Header />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText('List my business or service'));
    const sellerLink = screen.getByRole('link', { name: 'Become a Seller' });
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
    expect(screen.getByRole('link', { name: /List it from Services/i })).toHaveAttribute(
      'href',
      '/services/list-your-business',
    );
    expect(screen.queryByText(/Professional Services/i)).not.toBeInTheDocument();
    // Properties are posted from the property section, not applied for here.
    expect(screen.queryByLabelText(/Select Properties/i)).not.toBeInTheDocument();
  });

  test('the landing page sends people listing a property to Post Property', () => {
    render(
      <MemoryRouter initialEntries={['/seller']}>
        <SellerPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Post a property' })).toHaveAttribute(
      'href',
      '/properties/post',
    );
    expect(screen.queryByLabelText(/Select List Properties/i)).not.toBeInTheDocument();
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

  test('7. Signed out, the account step asks for a real sign-in, not a mock code', () => {
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=account']}>
        <SellerPage />
      </MemoryRouter>,
    );

    // It used to accept any six characters as a verified phone.
    expect(screen.getByRole('button', { name: 'Sign in with your phone' })).toBeInTheDocument();
    expect(screen.queryByText(/123456/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Verify OTP/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Continue →/ })).not.toBeInTheDocument();
  });

  test('7b. Signed in, the account step shows the verified account and moves on', () => {
    setSession(
      { id: 'u1', name: 'Ravi Kumar', phone: '+919845012345', isOnboarded: true },
      'buyer',
    );
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=account']}>
        <SellerPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Ravi Kumar')).toBeInTheDocument();
    expect(screen.getByText('+91 98450 12345')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Password/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Continue →/i }));
    expect(screen.getByTestId('step-selling-type')).toBeInTheDocument();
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

  test('9b. The identity step asks for the Aadhaar number but never a copy of the card', async () => {
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=identity']}>
        <SellerPage />
      </MemoryRouter>,
    );

    expect(screen.getByLabelText(/Aadhaar Number/i)).toBeInTheDocument();
    expect(await screen.findByLabelText(/PAN card copy/i)).toHaveAttribute('type', 'file');
    expect(screen.queryByLabelText(/Aadhaar card/i)).not.toBeInTheDocument();
  });

  test('10. Sensitive values are never written to browser storage or URLs', () => {
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=identity']}>
        <SellerPage />
      </MemoryRouter>,
    );

    const draftBtn = screen.getByRole('button', { name: /Save Draft/i });
    fireEvent.click(draftBtn);

    expect(localStorage.getItem('aadhaarNumber')).toBeNull();
    expect(localStorage.getItem('panNumber')).toBeNull();
    expect(localStorage.getItem('accountNumber')).toBeNull();
  });

  test('10b. A reload carries on where the applicant was, without their ID numbers', async () => {
    setSession({ id: 'u1', name: 'Ravi Kumar', phone: '+919845012345', isOnboarded: true }, 'buyer');
    vi.spyOn(sellerClient, 'fetchMySellerApplication').mockResolvedValue(null);
    const first = render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=selling-type']}>
        <SellerPage />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByLabelText(/Select Construction Materials/i));
    fireEvent.click(screen.getByRole('button', { name: 'Retailer' }));
    fireEvent.click(screen.getByRole('button', { name: /Continue →/i }));
    fireEvent.change(screen.getByLabelText(/Aadhaar Number/i), { target: { value: '234567890123' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Draft/i }));
    first.unmount();

    // As if reloaded straight onto a materials-only step.
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=business']}>
        <SellerPage />
      </MemoryRouter>,
    );

    expect(await screen.findByTestId('step-business')).toBeInTheDocument();
    expect(JSON.stringify({ ...localStorage })).not.toContain('234567890123');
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
    // The reason is beside the button, not at the top of a long step.
    expect(submitBtn.previousElementSibling).toHaveTextContent('Please check both required confirmation boxes');

    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
    fireEvent.click(submitBtn);

    expect(screen.getByText(/Submit Application for Review?/i)).toBeInTheDocument();
  });

  test('13, 14 & 15. The status screen shows what the server says, and nothing else', async () => {
    // This used to drive a "Dev Status Preview Simulator" that shipped to real
    // applicants and let them change their own displayed status. The states it
    // switched between — personal_approved, full_approved — were words the API
    // has never sent.
    setSession({ id: 'u1', name: 'Srujan', isOnboarded: true } as never, 'buyer');
    const check = vi.spyOn(sellerClient, 'fetchMySellerApplication').mockResolvedValue(null);
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=status']}>
        <SellerPage />
      </MemoryRouter>,
    );

    expect(await screen.findByTestId('step-status')).toBeInTheDocument();
    // Nothing has been sent, so nothing is under review.
    expect(screen.getByText('Application not sent yet')).toBeInTheDocument();
    expect(screen.queryByText(/Dev Status Preview/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /PERSONAL APPROVED/i })).not.toBeInTheDocument();
    check.mockRestore();
  });

  test('16. Signed out, the status screen claims nothing about an application', () => {
    clearSession();
    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=status']}>
        <SellerPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Sign in to see your application.')).toBeInTheDocument();
    expect(screen.queryByText('Application not sent yet')).not.toBeInTheDocument();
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

describe('Checking for an existing application', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  test('an unreachable server is not "you have never applied"', async () => {
    // Before this, the rejection went unhandled and the page quietly showed a
    // blank form — so somebody who had already applied was invited to send a
    // second application, which is the exact thing that fetch exists to stop.
    setSession({ id: 'u1', name: 'Srujan', isOnboarded: true } as never, 'buyer');
    vi.spyOn(sellerClient, 'fetchMySellerApplication').mockRejectedValue(new Error('offline'));

    render(
      <MemoryRouter initialEntries={['/seller']}>
        <SellerPage />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/could not check/i));
  });

  test('says nothing when the check succeeds', async () => {
    setSession({ id: 'u1', name: 'Srujan', isOnboarded: true } as never, 'buyer');
    vi.spyOn(sellerClient, 'fetchMySellerApplication').mockResolvedValue(null);

    render(
      <MemoryRouter initialEntries={['/seller']}>
        <SellerPage />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByTestId('seller-landing')).toBeInTheDocument());
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('a draft that held only services is sent back to choose a selling type', async () => {
    setSession({ id: 'u1', name: 'Srujan', isOnboarded: true } as never, 'buyer');
    vi.spyOn(sellerClient, 'fetchMySellerApplication').mockResolvedValue(null);
    localStorage.setItem(
      'buybuild_seller_application_draft_v1',
      JSON.stringify({ userId: 'u1', selling: { selectedTypes: ['services'] } }),
    );

    render(
      <MemoryRouter initialEntries={['/seller?view=wizard&step=review']}>
        <SellerPage />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByTestId('step-selling-type')).toBeInTheDocument());
  });
});
