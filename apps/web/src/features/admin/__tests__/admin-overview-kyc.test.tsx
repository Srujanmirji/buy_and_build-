import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAdminOverview, fetchAuditLog } from '../admin.api';
import { AdminOverview } from '../components/AdminOverview';

vi.mock('../admin.api', () => ({ fetchAdminOverview: vi.fn(), fetchAuditLog: vi.fn() }));

function show(answer: Promise<{ pendingKycCount: number }>) {
  vi.mocked(fetchAuditLog).mockResolvedValue([]);
  vi.mocked(fetchAdminOverview).mockReturnValue(
    answer.then((part) => ({
      agentCount: 0,
      awaitingReview: 0,
      orderCount: 0,
      outstandingCommissionPoints: 0,
      providerCount: 0,
      publishedListings: 0,
      revenuePaise: 0,
      userCount: 0,
      ...part,
    })) as ReturnType<typeof fetchAdminOverview>,
  );
  return render(<AdminOverview onNavigateTab={() => undefined} />);
}

afterEach(() => vi.clearAllMocks());

describe('dashboard KYC queue', () => {
  it.each([
    [3, '3 agent applications waiting for review'],
    [1, '1 agent application waiting for review'],
  ])('with %i waiting says so and offers Review', async (pendingKycCount, text) => {
    show(Promise.resolve({ pendingKycCount }));
    await waitFor(() => expect(screen.getByTestId('kyc-summary')).toHaveTextContent(text));
    expect(screen.getByRole('button', { name: 'Review' })).toBeInTheDocument();
  });

  it('says when nothing is waiting', async () => {
    show(Promise.resolve({ pendingKycCount: 0 }));
    expect(await screen.findByText('No agent applications waiting for review.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Review' })).not.toBeInTheDocument();
  });

  it('says when it is still loading', () => {
    show(new Promise(() => undefined));
    expect(screen.getByTestId('kyc-summary')).toHaveTextContent('Loading…');
  });

  it('says when the count could not be loaded', async () => {
    show(Promise.reject(new Error('down')));
    expect(await screen.findByText('Could not load the queue.')).toBeInTheDocument();
  });

  it('names no invented sellers', async () => {
    const { container } = show(Promise.resolve({ pendingKycCount: 0 }));
    await screen.findByText('No admin actions recorded yet.');
    expect(container.textContent).not.toMatch(/Shree Ram Steels|BuildCorp|Metro Cements/);
  });
});
