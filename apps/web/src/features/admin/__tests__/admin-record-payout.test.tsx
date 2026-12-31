import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { PayoutDue } from '@buybuild/contracts/types';
import { PayoutsView } from '../components/PayoutsView';
import * as client from '../admin.api';
import { ApiError } from '../../../shared/api/problem';

const SELLER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

const row = (orderCode: string, amountPaise: number, sellerId = SELLER): PayoutDue => ({
  orderCode,
  sellerId,
  sellerName: sellerId === SELLER ? 'Sri Balaji Steel' : 'Dharwad Traders',
  amountPaise,
  grossPaise: amountPaise,
  commissionPaise: 0,
  refundedPaise: 0,
  deliveredAt: null,
  releaseAt: '2026-12-01T00:00:00.000Z',
});

const balance = (sellerId: string, sellerName: string) => ({
  sellerId,
  sellerName,
  awaitingDeliveryPaise: 0,
  heldPaise: 0,
  releasablePaise: 0,
  paidOutPaise: 0,
  adjustmentPaise: 0,
  owedNowPaise: 0,
});

function stub(
  pages: Record<string, { items: PayoutDue[]; total: number; owedBackPaise: number | null }>,
) {
  vi.spyOn(client, 'fetchPayoutSettings').mockResolvedValue({ holdDays: 3 } as never);
  vi.spyOn(client, 'fetchPayoutHistory').mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    limit: 25,
  });
  vi.spyOn(client, 'fetchSellerBalances').mockResolvedValue([
    balance(SELLER, 'Sri Balaji Steel'),
    balance(OTHER, 'Dharwad Traders'),
  ] as never);
  return vi.spyOn(client, 'fetchPayoutsDue').mockImplementation(async (query = {}) => {
    const page = pages[`${query.sellerId ?? 'all'}:${query.page ?? 1}`];
    if (!page) throw new Error(`no stub for ${JSON.stringify(query)}`);
    return { ...page, page: query.page ?? 1, limit: 200 };
  });
}

const renderAt = (search = '') =>
  render(
    <MemoryRouter initialEntries={[`/admin?tab=payouts${search}`]}>
      <PayoutsView />
    </MemoryRouter>,
  );

describe('recording a payout from the payouts screen', () => {
  beforeEach(() => vi.restoreAllMocks());

  test("ticking a seller's orders fills in their sum, less what the seller owes back", async () => {
    stub({
      [`${SELLER}:1`]: {
        items: [row('BB-0001', 50_000), row('BB-0002', 30_000), row('BB-0003', 7_500)],
        total: 3,
        owedBackPaise: 10_000,
      },
    });
    const user = userEvent.setup();
    renderAt(`&seller=${SELLER}`);

    await user.click(await screen.findByRole('checkbox', { name: /BB-0001/ }));
    await user.click(screen.getByRole('checkbox', { name: /BB-0002/ }));

    expect(screen.getByLabelText(/amount sent/i)).toHaveValue(700);
    expect(screen.getByText(/owes ₹100 back/i)).toBeInTheDocument();
  });

  test('without a seller chosen there is nothing to tick', async () => {
    stub({
      'all:1': {
        items: [row('BB-0001', 50_000), row('BB-0009', 1_000, OTHER)],
        total: 2,
        owedBackPaise: null,
      },
    });
    renderAt();

    expect(await screen.findByText('BB-0009')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByText(/choose a seller/i)).toBeInTheDocument();
  });

  test('choosing a seller loads only their orders', async () => {
    const due = stub({
      'all:1': {
        items: [row('BB-0001', 50_000), row('BB-0009', 1_000, OTHER)],
        total: 2,
        owedBackPaise: null,
      },
      [`${OTHER}:1`]: { items: [row('BB-0009', 1_000, OTHER)], total: 1, owedBackPaise: 0 },
    });
    const user = userEvent.setup();
    renderAt();

    await user.selectOptions(await screen.findByLabelText(/^seller$/i), OTHER);

    expect(await screen.findByRole('checkbox', { name: /BB-0009/ })).toBeInTheDocument();
    expect(screen.queryByText('BB-0001')).not.toBeInTheDocument();
    expect(due).toHaveBeenLastCalledWith({ sellerId: OTHER, page: 1 });
  });

  test('a recorded payout sends what was ticked, and the paid rows leave the list', async () => {
    const due = stub({
      [`${SELLER}:1`]: {
        items: [row('BB-0001', 50_000), row('BB-0002', 30_000)],
        total: 2,
        owedBackPaise: 0,
      },
    });
    const record = vi.spyOn(client, 'recordPayout').mockImplementation(async (input) => {
      due.mockResolvedValue({
        items: [row('BB-0002', 30_000)],
        total: 1,
        owedBackPaise: 0,
        page: 1,
        limit: 200,
      });
      return {
        payoutId: input.payoutId,
        sellerId: SELLER,
        amountPaise: 50_000,
        paidOrderCodes: ['BB-0001'],
        nettedOrderCodes: [],
        recordedAt: '2026-12-11T10:00:00.000Z',
      };
    });
    const user = userEvent.setup();
    renderAt(`&seller=${SELLER}`);

    await user.click(await screen.findByRole('checkbox', { name: /BB-0001/ }));
    await user.type(screen.getByLabelText(/bank reference/i), ' UTR123456 ');
    await user.click(screen.getByRole('button', { name: /record ₹500 paid/i }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/recorded ₹500/i));
    expect(record).toHaveBeenCalledWith({
      payoutId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      sellerId: SELLER,
      orderCodes: ['BB-0001'],
      reference: 'UTR123456',
      amountPaise: 50_000,
    });
    // The list is read again: what is still due comes back, what was paid does not.
    expect(await screen.findByText('BB-0002')).toBeInTheDocument();
    expect(screen.queryByText('BB-0001')).not.toBeInTheDocument();
  });

  test('a refusal keeps the form filled in, and a retry sends the same payout id', async () => {
    stub({
      [`${SELLER}:1`]: { items: [row('BB-0001', 50_000)], total: 1, owedBackPaise: 0 },
    });
    const record = vi
      .spyOn(client, 'recordPayout')
      .mockRejectedValueOnce(new ApiError(409, 'BB-0001 has a refund still in progress.'))
      .mockRejectedValueOnce(new Error('Network error'));
    const user = userEvent.setup();
    renderAt(`&seller=${SELLER}`);

    await user.click(await screen.findByRole('checkbox', { name: /BB-0001/ }));
    await user.type(screen.getByLabelText(/bank reference/i), 'UTR123456');
    await user.click(screen.getByRole('button', { name: /record ₹500 paid/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/refund still in progress/i);
    expect(screen.getByRole('checkbox', { name: /BB-0001/ })).toBeChecked();
    expect(screen.getByLabelText(/bank reference/i)).toHaveValue('UTR123456');
    expect(screen.getByLabelText(/amount sent/i)).toHaveValue(500);

    await user.click(screen.getByRole('button', { name: /record ₹500 paid/i }));
    await waitFor(() => expect(record).toHaveBeenCalledTimes(2));
    expect(record.mock.calls[1]![0].payoutId).toBe(record.mock.calls[0]![0].payoutId);
  });

  test('a seller who owes back as much as the ticked orders cannot be recorded', async () => {
    stub({
      [`${SELLER}:1`]: { items: [row('BB-0002', 5_000)], total: 1, owedBackPaise: 8_000 },
    });
    const user = userEvent.setup();
    renderAt(`&seller=${SELLER}`);

    await user.click(await screen.findByRole('checkbox', { name: /BB-0002/ }));
    await user.type(screen.getByLabelText(/bank reference/i), 'UTR123456');

    expect(screen.getByText(/tick more orders/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /record/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /record/i })).toHaveAccessibleDescription(/owes back/);
  });

  test('Load more brings in the next page, so order 201 can be paid', async () => {
    const first = Array.from({ length: 200 }, (_, i) =>
      row(`BB-${String(i + 1).padStart(4, '0')}`, 100),
    );
    const due = stub({
      [`${SELLER}:1`]: { items: first, total: 201, owedBackPaise: 0 },
      [`${SELLER}:2`]: { items: [row('BB-0201', 100)], total: 201, owedBackPaise: 0 },
    });
    const user = userEvent.setup();
    renderAt(`&seller=${SELLER}`);

    await screen.findByText('BB-0200');
    expect(screen.queryByText('BB-0201')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /load more/i }));

    const table = await screen.findByRole('table', { name: /past their hold/i });
    expect(await within(table).findByText('BB-0201')).toBeInTheDocument();
    expect(due).toHaveBeenLastCalledWith({ sellerId: SELLER, page: 2 });
    expect(screen.queryByRole('button', { name: /load more/i })).not.toBeInTheDocument();
  });

  test('a lost answer locks the form, so the retry is the same payout and cannot become a second one', async () => {
    stub({
      [`${SELLER}:1`]: {
        items: [row('BB-0001', 50_000), row('BB-0002', 30_000)],
        total: 2,
        owedBackPaise: 0,
      },
    });
    const record = vi
      .spyOn(client, 'recordPayout')
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({
        payoutId: 'x',
        sellerId: SELLER,
        amountPaise: 50_000,
        paidOrderCodes: ['BB-0001'],
        nettedOrderCodes: [],
        recordedAt: '2026-12-11T10:00:00.000Z',
      });
    const user = userEvent.setup();
    renderAt(`&seller=${SELLER}`);

    await user.click(await screen.findByRole('checkbox', { name: /BB-0001/ }));
    await user.type(screen.getByLabelText(/bank reference/i), 'UTR123456');
    await user.click(screen.getByRole('button', { name: /record ₹500 paid/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/may already be recorded/i);
    await waitFor(() => expect(alert).toHaveFocus());
    expect(screen.getByRole('checkbox', { name: /BB-0002/ })).toBeDisabled();
    expect(screen.getByLabelText(/amount sent/i)).toBeDisabled();
    expect(screen.getByLabelText(/bank reference/i)).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /record ₹500 paid/i }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/recorded ₹500/i));
    expect(record.mock.calls[1]![0]).toEqual(record.mock.calls[0]![0]);
    await waitFor(() => expect(screen.getByRole('status')).toHaveFocus());
  });

  test('a refusal moves focus to the reason, and the form stays editable', async () => {
    stub({ [`${SELLER}:1`]: { items: [row('BB-0001', 50_000)], total: 1, owedBackPaise: 0 } });
    vi.spyOn(client, 'recordPayout').mockRejectedValueOnce(
      new ApiError(409, 'These orders come to ₹400.00, not ₹500.00.'),
    );
    const user = userEvent.setup();
    renderAt(`&seller=${SELLER}`);

    await user.click(await screen.findByRole('checkbox', { name: /BB-0001/ }));
    await user.type(screen.getByLabelText(/bank reference/i), 'UTR123456');
    await user.click(screen.getByRole('button', { name: /record ₹500 paid/i }));

    const alert = await screen.findByRole('alert');
    await waitFor(() => expect(alert).toHaveFocus());
    expect(screen.getByLabelText(/amount sent/i)).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: /BB-0001/ })).toBeEnabled();
  });

  test('a page that comes back after switching seller is dropped', async () => {
    const first = Array.from({ length: 200 }, (_, i) =>
      row(`BB-${String(i + 1).padStart(4, '0')}`, 100),
    );
    let releasePage2: () => void = () => {};
    stub({
      [`${SELLER}:1`]: { items: first, total: 201, owedBackPaise: 0 },
      [`${OTHER}:1`]: { items: [row('BB-0900', 1_000, OTHER)], total: 1, owedBackPaise: 0 },
    });
    const due = vi.mocked(client.fetchPayoutsDue);
    const fallback = due.getMockImplementation()!;
    due.mockImplementation(async (query = {}) => {
      if (query.sellerId === SELLER && query.page === 2) {
        await new Promise<void>((resolve) => (releasePage2 = resolve));
        return { items: [row('BB-0201', 100)], total: 201, owedBackPaise: 0, page: 2, limit: 200 };
      }
      return fallback(query);
    });
    const user = userEvent.setup();
    renderAt(`&seller=${SELLER}`);

    await screen.findByText('BB-0200');
    await user.click(screen.getByRole('button', { name: /load more/i }));
    await user.selectOptions(screen.getByLabelText(/^seller$/i), OTHER);
    await screen.findByRole('checkbox', { name: /BB-0900/ });
    releasePage2();

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText('BB-0201')).not.toBeInTheDocument();
    expect(screen.queryByText('BB-0001')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /BB-0900/ })).toBeInTheDocument();
  });

  test('after a payout, the paid rows are gone even if reading the list again fails', async () => {
    const due = stub({
      [`${SELLER}:1`]: { items: [row('BB-0001', 50_000)], total: 1, owedBackPaise: 0 },
    });
    vi.spyOn(client, 'recordPayout').mockImplementation(async () => {
      due.mockRejectedValue(new Error('Could not load what is due.'));
      return {
        payoutId: 'x',
        sellerId: SELLER,
        amountPaise: 50_000,
        paidOrderCodes: ['BB-0001'],
        nettedOrderCodes: [],
        recordedAt: '2026-12-11T10:00:00.000Z',
      };
    });
    const user = userEvent.setup();
    renderAt(`&seller=${SELLER}`);

    await user.click(await screen.findByRole('checkbox', { name: /BB-0001/ }));
    await user.type(screen.getByLabelText(/bank reference/i), 'UTR123456');
    await user.click(screen.getByRole('button', { name: /record ₹500 paid/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load/i);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/recorded ₹500/i);
  });
});
