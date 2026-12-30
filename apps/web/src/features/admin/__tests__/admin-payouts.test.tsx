import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render as renderBare, screen, waitFor, fireEvent } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { PayoutsView } from '../components/PayoutsView';
import * as client from '../admin.api';

const render = (ui: ReactElement) =>
  renderBare(<MemoryRouter initialEntries={['/admin?tab=payouts']}>{ui}</MemoryRouter>);

const balance = (over: Record<string, unknown> = {}) => ({
  sellerId: 'seller-1',
  sellerName: 'Sri Balaji Steel',
  awaitingDeliveryPaise: 0,
  heldPaise: 0,
  releasablePaise: 0,
  paidOutPaise: 0,
  adjustmentPaise: 0,
  owedNowPaise: 0,
  ...over,
});

function stub({
  balances = [] as unknown[],
  due = [] as unknown[],
  holdDays = 3,
} = {}) {
  vi.spyOn(client, 'fetchPayoutSettings').mockResolvedValue({ holdDays } as never);
  vi.spyOn(client, 'fetchSellerBalances').mockResolvedValue(balances as never);
  vi.spyOn(client, 'fetchPayoutsDue').mockResolvedValue({
    items: due,
    total: due.length,
    owedBackPaise: null,
    page: 1,
    limit: 200,
  } as never);
}

describe('what the platform owes its sellers', () => {
  beforeEach(() => vi.restoreAllMocks());

  test('money inside the damage window is shown as held, not as payable', async () => {
    // The failure this guards: a console reporting ₹48,200 payable on an order
    // the customer could still report damaged, and somebody paying it out.
    stub({ balances: [balance({ heldPaise: 4_820_000, owedNowPaise: 0 })] });

    render(<PayoutsView />);

    await waitFor(() => expect(screen.getByTestId('payouts-view')).toBeInTheDocument());

    expect(screen.getByTestId('payouts-total-payable').textContent).toMatch(/₹0/);
    expect(screen.getByTestId('payouts-total-held').textContent).toMatch(/48,200/);
  });

  test('money past its window is shown as payable', async () => {
    stub({ balances: [balance({ releasablePaise: 4_820_000, owedNowPaise: 4_820_000 })] });

    render(<PayoutsView />);

    await waitFor(() =>
      expect(screen.getByTestId('payouts-total-payable').textContent).toMatch(/48,200/),
    );
  });

  test('an order nobody has delivered is not counted as either', async () => {
    // The clock starts at delivery. Until then there is nothing to count down,
    // and nothing to show a seller.
    stub({ balances: [balance({ awaitingDeliveryPaise: 1_240_000 })] });

    render(<PayoutsView />);

    await waitFor(() => expect(screen.getByTestId('payouts-view')).toBeInTheDocument());
    expect(screen.getByTestId('payouts-total-payable').textContent).toMatch(/₹0/);
    expect(screen.getByTestId('payouts-total-held').textContent).toMatch(/₹0/);
  });

  test('with no sellers it says so rather than showing an empty table', async () => {
    stub();

    render(<PayoutsView />);

    await waitFor(() => expect(screen.getByTestId('payouts-empty')).toBeInTheDocument());
  });

  test('saving the hold period says it only affects future deliveries', async () => {
    // Otherwise somebody shortening it expects yesterday's orders to become
    // payable, and is wrong.
    stub();
    vi.spyOn(client, 'savePayoutHoldDays').mockResolvedValue({ holdDays: 2 } as never);

    render(<PayoutsView />);

    await waitFor(() => expect(screen.getByTestId('payouts-view')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/days/i), { target: { value: '91' } });
    expect(screen.getByRole('button', { name: /save/i })).toHaveAccessibleDescription(
      'Enter whole days from 0 to 90.',
    );
    fireEvent.change(screen.getByLabelText(/days/i), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /save/i }));

    expect(await screen.findByText(/from now on/i)).toHaveAttribute('role', 'status');
    expect(client.savePayoutHoldDays).toHaveBeenCalledWith(2);
  });

  test('a seller who owes a refund back is shown owing, and does not lower what others are owed', async () => {
    stub({
      balances: [
        balance({ owedNowPaise: -299_990 }),
        balance({ sellerId: 'seller-2', sellerName: 'Dharwad Traders', owedNowPaise: 1_000_000 }),
      ],
    });

    render(<PayoutsView />);

    await waitFor(() => expect(screen.getByTestId('payouts-view')).toBeInTheDocument());
    expect(screen.getByText(/owes ₹2,999\.90 back/i)).toBeInTheDocument();
    expect(screen.getByTestId('payouts-total-payable').textContent).toMatch(/10,000/);
  });

  test('a partly refunded order shows what went back to the buyer', async () => {
    stub({
      balances: [balance()],
      due: [
        {
          orderCode: 'BB-0001',
          sellerId: 'seller-1',
          sellerName: 'Sri Balaji Steel',
          amountPaise: 60_000,
          grossPaise: 100_000,
          commissionPaise: 6_667,
          refundedPaise: 33_333,
          deliveredAt: null,
          releaseAt: null,
        },
      ],
    });

    render(<PayoutsView />);

    const refunded = await screen.findByRole('columnheader', { name: 'Refunded' });
    expect(refunded).toBeInTheDocument();
    expect(screen.getByText('₹333.33')).toBeInTheDocument();
    expect(screen.getByText('₹600')).toBeInTheDocument();
  });

  test('a hold of zero warns that there is no damage window at all', async () => {
    stub({ holdDays: 3 });

    render(<PayoutsView />);

    await waitFor(() => expect(screen.getByTestId('payouts-view')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/days/i), { target: { value: '0' } });

    expect(screen.getByText(/no window for the customer to report damage/i)).toBeInTheDocument();
  });
});
