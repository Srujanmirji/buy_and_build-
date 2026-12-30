import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { LedgerOrder } from '@buybuild/contracts/types';
import { RefundOrderForm } from '../components/RefundOrderForm';

it('says why a refund cannot be reviewed yet', () => {
  const order = {
    orderCode: 'BB-1',
    totalPaise: 10_000,
    refundedPaise: 0,
    refundingPaise: 0,
  } as LedgerOrder;
  render(<RefundOrderForm order={order} onClose={vi.fn()} onRefunded={vi.fn()} />);

  expect(screen.getByRole('button', { name: 'Review refund' })).toHaveAccessibleDescription(
    'Say why, in a few words. It goes in the audit log.',
  );
});
