import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { PayoutsView } from '../features/admin/components/PayoutsView';
import * as client from '../features/admin/admin.client';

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
  vi.spyOn(client, 'fetchPayoutsDue').mockResolvedValue(due as never);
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
    fireEvent.change(screen.getByLabelText(/days/i), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/from now on/i),
    );
    expect(client.savePayoutHoldDays).toHaveBeenCalledWith(2);
  });

  test('a hold of zero warns that there is no damage window at all', async () => {
    stub({ holdDays: 3 });

    render(<PayoutsView />);

    await waitFor(() => expect(screen.getByTestId('payouts-view')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/days/i), { target: { value: '0' } });

    expect(screen.getByText(/no window for the customer to report damage/i)).toBeInTheDocument();
  });
});
