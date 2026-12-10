import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { SellerStatement, SellerStatementEntry } from '@buybuild/contracts/types';
import { SellerEarningsPage } from '../routes/SellerEarningsPage';
import { setSession } from '../../../shared/stores/session.store';
import * as client from '../seller.api';

const entry = (over: Partial<SellerStatementEntry> = {}): SellerStatementEntry => ({
  id: crypto.randomUUID(),
  entryType: 'sale',
  amountPaise: 273_975,
  grossPaise: 281_000,
  commissionPaise: 7_025,
  orderCode: 'BNB-2026-000101',
  note: 'Order BNB-2026-000101',
  createdAt: '2026-12-09T05:30:00.000Z',
  ...over,
});

const statement = (
  items: SellerStatementEntry[],
  over: Partial<SellerStatement> = {},
): SellerStatement => ({
  summary: {
    awaitingDeliveryPaise: 120_000,
    heldPaise: 50_000,
    releasablePaise: 400_000,
    paidOutPaise: 250_000,
    adjustmentPaise: -10_000,
    owedNowPaise: 140_000,
  },
  nextReleaseAt: '2026-12-14T00:00:00.000Z',
  items,
  total: items.length,
  page: 1,
  limit: 20,
  ...over,
});

function Where() {
  return <p data-testid="where">{useLocation().search}</p>;
}

function renderPage(url = '/seller/earnings') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/seller/earnings"
          element={
            <>
              <SellerEarningsPage />
              <Where />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("A seller's earnings", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setSession({ id: 'u1', name: 'Ravi', isOnboarded: true } as never, 'buyer');
  });

  test('shows a loading skeleton before the statement arrives', () => {
    vi.spyOn(client, 'fetchSellerStatement').mockReturnValue(new Promise(() => {}));

    renderPage();

    expect(screen.getByRole('status', { name: 'Loading your earnings' })).toBeInTheDocument();
  });

  test('shows what is owed now and the rest of the balance in rupees', async () => {
    vi.spyOn(client, 'fetchSellerStatement').mockResolvedValue(statement([entry()]));

    renderPage();

    const summary = await screen.findByRole('region', { name: 'Your balance' });
    expect(within(summary).getByTestId('owed-now')).toHaveTextContent('₹1,400');
    expect(within(summary).getByText('₹1,200')).toBeInTheDocument();
    expect(within(summary).getByText('₹500')).toBeInTheDocument();
    expect(within(summary).getByText('₹2,500')).toBeInTheDocument();
    expect(within(summary).getByText(/14 Dec/)).toBeInTheDocument();
  });

  test('lists each entry with its kind, order and signed amount', async () => {
    vi.spyOn(client, 'fetchSellerStatement').mockResolvedValue(
      statement([
        entry({
          entryType: 'payout',
          amountPaise: -250_000,
          orderCode: 'BNB-2026-000099',
          grossPaise: null,
          commissionPaise: null,
        }),
        entry({
          entryType: 'refund',
          amountPaise: -10_000,
          grossPaise: null,
          commissionPaise: null,
        }),
        entry(),
      ]),
    );

    renderPage();

    const rows = within(await screen.findByRole('table'))
      .getAllByRole('row')
      .slice(1);
    expect(rows[0]).toHaveTextContent(/Paid to your bank/);
    expect(rows[0]).toHaveTextContent('−₹2,500');
    expect(rows[1]).toHaveTextContent(/Refund/);
    expect(rows[1]).toHaveTextContent('−₹100');
    expect(rows[2]).toHaveTextContent(/Sale/);
    expect(rows[2]).toHaveTextContent('+₹2,739.75');
    expect(rows[2]).toHaveTextContent('BNB-2026-000101');
  });

  test('shows a kind of entry it does not know instead of failing', async () => {
    vi.spyOn(client, 'fetchSellerStatement').mockResolvedValue(
      statement([
        entry({
          entryType: 'tds_withheld',
          amountPaise: -2_000,
          orderCode: null,
          note: 'TDS for November',
        }),
      ]),
    );

    renderPage();

    const row = within(await screen.findByRole('table')).getAllByRole('row')[1]!;
    expect(row).toHaveTextContent(/Tds withheld/);
    expect(row).toHaveTextContent('TDS for November');
    expect(row).toHaveTextContent('−₹20');
  });

  test('says so when nothing has been earned yet', async () => {
    vi.spyOn(client, 'fetchSellerStatement').mockResolvedValue(
      statement([], {
        summary: {
          awaitingDeliveryPaise: 0,
          heldPaise: 0,
          releasablePaise: 0,
          paidOutPaise: 0,
          adjustmentPaise: 0,
          owedNowPaise: 0,
        },
        nextReleaseAt: null,
      }),
    );

    renderPage();

    expect(await screen.findByText('Nothing earned yet')).toBeInTheDocument();
  });

  test('shows the error the server gave', async () => {
    vi.spyOn(client, 'fetchSellerStatement').mockRejectedValue(
      new Error('This seller account is suspended.'),
    );

    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('This seller account is suspended.');
  });

  test('keeps the page in the URL and asks the server for it', async () => {
    const fetch = vi
      .spyOn(client, 'fetchSellerStatement')
      .mockResolvedValue(statement([entry()], { total: 45 }));
    const user = userEvent.setup();

    renderPage();
    await user.click(await screen.findByRole('button', { name: /older/i }));

    expect(screen.getByTestId('where')).toHaveTextContent('?page=2');
    expect(fetch).toHaveBeenLastCalledWith({ page: 2, limit: 20 });
  });

  test('reads the page from the URL on arrival', async () => {
    const fetch = vi
      .spyOn(client, 'fetchSellerStatement')
      .mockResolvedValue(statement([entry()], { total: 45, page: 3 }));

    renderPage('/seller/earnings?page=3');

    expect(await screen.findByText('Page 3 of 3')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith({ page: 3, limit: 20 });
  });

  test('a page past the end offers a way back instead of saying nothing was earned', async () => {
    const fetch = vi
      .spyOn(client, 'fetchSellerStatement')
      .mockResolvedValue(statement([], { total: 45, page: 7 }));
    const user = userEvent.setup();

    renderPage('/seller/earnings?page=7');

    expect(await screen.findByText(/There is no page 7/)).toBeInTheDocument();
    expect(screen.queryByText('Nothing earned yet')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'See your latest entries' }));
    expect(screen.getByTestId('where')).toHaveTextContent(/^$/);
    expect(fetch).toHaveBeenLastCalledWith({ page: 1, limit: 20 });
  });

  test('turning a page keeps keyboard focus on the pager', async () => {
    vi.spyOn(client, 'fetchSellerStatement').mockResolvedValue(statement([entry()], { total: 45 }));
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: /older/i }));
    await screen.findByText('Page 2 of 3');

    expect(screen.getByRole('button', { name: /older/i })).toHaveFocus();
  });

  test('reaching the first page keeps focus on the button just pressed', async () => {
    const fetch = vi
      .spyOn(client, 'fetchSellerStatement')
      .mockResolvedValue(statement([entry()], { total: 45 }));
    const user = userEvent.setup();
    renderPage('/seller/earnings?page=2');

    await user.click(await screen.findByRole('button', { name: /newer/i }));
    await screen.findByText('Page 1 of 3');

    const newer = screen.getByRole('button', { name: /newer/i });
    expect(newer).toHaveFocus();
    expect(newer).toHaveAttribute('aria-disabled', 'true');
    const calls = fetch.mock.calls.length;
    await user.click(newer);
    expect(fetch.mock.calls.length).toBe(calls);
  });

  test('Older on the last page goes nowhere', async () => {
    vi.spyOn(client, 'fetchSellerStatement').mockResolvedValue(
      statement([entry()], { total: 45, page: 3 }),
    );
    const user = userEvent.setup();
    renderPage('/seller/earnings?page=3');

    await user.click(await screen.findByRole('button', { name: /older/i }));

    expect(screen.getByTestId('where')).toHaveTextContent('?page=3');
  });
});
