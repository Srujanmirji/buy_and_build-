import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SellerApplicationCard } from '../components/SellerApplicationCard';
import * as client from '../admin.api';

const document = (over: Record<string, unknown> = {}) => ({
  id: 'doc-1',
  kind: 'aadhaar',
  contentType: 'application/pdf',
  sizeBytes: 240_000,
  originalName: 'aadhaar.pdf',
  uploadedAt: '2026-08-22T00:00:00.000Z',
  ...over,
});

const APPLICATION = {
  id: '11111111-1111-4111-8111-111111111111',
  referenceNumber: 'BNB-SELLER-2026-1',
  status: 'submitted',
  sellerTypes: ['materials'],
  businessName: 'Sterling Materials LLP',
  businessType: 'LLP',
  gstin: '29AAAAA0000A1Z5',
  primaryCity: 'Hubballi',
  aadhaarLast4: '4921',
  bankAccountLast4: '8890',
  applicantName: 'Robert Sterling',
  applicantPhone: '+919845012345',
  submittedAt: '2026-08-22T00:00:00.000Z',
};

describe('SellerApplicationCard', () => {
  it('shows identity numbers as last four only', async () => {
    const card = render(
      <SellerApplicationCard application={APPLICATION} onDecide={vi.fn()} />,
    );

    expect(screen.getByText(/Aadhaar ending 4921/)).toBeInTheDocument();
    expect(screen.getByText(/account ending 8890/)).toBeInTheDocument();

    // The applicant's phone is shown on purpose — an admin has to be able to
    // ring them. What must never appear is a full Aadhaar or account number,
    // and the server does not hold either.
    expect(card.container.textContent).not.toMatch(/123456784921|9876543210008890/);
  });

  it('passes the decision and reason to the server', async () => {
    const onDecide = vi.fn().mockResolvedValue(undefined);
    render(<SellerApplicationCard application={APPLICATION} onDecide={onDecide} />);

    const reason = screen.getByLabelText(/Reason/i);
    reason.focus();
    (reason as HTMLInputElement).value = 'GST certificate unreadable';
    reason.dispatchEvent(new Event('input', { bubbles: true }));

    screen.getByRole('button', { name: 'Ask for more' }).click();

    await waitFor(() =>
      expect(onDecide).toHaveBeenCalledWith(
        APPLICATION.id,
        'more_info_required',
        expect.any(String),
      ),
    );
  });

  it('offers no decision on an application already decided', () => {
    render(
      <SellerApplicationCard
        application={{ ...APPLICATION, status: 'approved' }}
        onDecide={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.getByText('approved')).toBeInTheDocument();
  });

  it('offers only Reject while waiting on an applicant, who may never answer', async () => {
    const onDecide = vi.fn().mockResolvedValue(undefined);
    render(
      <SellerApplicationCard
        application={{ ...APPLICATION, status: 'more_info_required' }}
        onDecide={onDecide}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ask for more' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Reason (required to reject)'), {
      target: { value: 'Account deleted' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));

    await waitFor(() =>
      expect(onDecide).toHaveBeenCalledWith(APPLICATION.id, 'rejected', 'Account deleted'),
    );
  });

  it('says plainly that documents are missing', async () => {
    // An admin must not read a document-less application as fully verified.
    vi.spyOn(client, 'fetchApplicationDocuments').mockResolvedValue([]);

    render(<SellerApplicationCard application={APPLICATION} onDecide={vi.fn()} />);

    expect(await screen.findByTestId('no-documents')).toHaveTextContent(/cannot be verified/i);
  });

  it('each uploaded document is a link a reviewer can open', async () => {
    // The point of storing them. A list that only counts them is not a review.
    vi.spyOn(client, 'fetchApplicationDocuments').mockResolvedValue([
      document(),
      document({ id: 'doc-2', kind: 'pan' }),
    ] as never);

    render(<SellerApplicationCard application={APPLICATION} onDecide={vi.fn()} />);

    const aadhaar = await screen.findByRole('link', { name: /aadhaar card/i });
    expect(aadhaar).toHaveAttribute('href', '/v1/admin/seller-applications/documents/doc-1/file');
    expect(screen.getByRole('link', { name: /pan card/i })).toBeInTheDocument();
  });

  it('a failed load says so rather than looking like no documents', async () => {
    // Silence here reads as "nothing was uploaded", and an application gets
    // rejected for a missing document that is sitting on the server.
    vi.spyOn(client, 'fetchApplicationDocuments').mockRejectedValue(new Error('network'));

    render(<SellerApplicationCard application={APPLICATION} onDecide={vi.fn()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load the documents/i);
  });
});
