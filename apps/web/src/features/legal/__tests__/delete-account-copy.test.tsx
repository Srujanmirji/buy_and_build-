import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

async function pageText(isOrdering: boolean) {
  vi.resetModules();
  vi.doMock('../../../shared/lib/materials-ordering', () => ({ MATERIALS_ORDERING: isOrdering }));
  const { DeleteAccountPage } = await import('../routes/DeleteAccountPage');
  const { container } = render(
    <MemoryRouter>
      <DeleteAccountPage />
    </MemoryRouter>,
  );
  expect(screen.getByRole('heading', { name: /Before you delete/ })).toBeInTheDocument();
  return container.textContent ?? '';
}

afterEach(() => vi.doUnmock('../../../shared/lib/materials-ordering'));

describe('the delete account page', () => {
  it('speaks of no order, buyer or delivery while ordering is off, and still says what is kept', async () => {
    const text = await pageText(false);
    expect(text).not.toMatch(/\border|buyer can cancel|deliver/i);
    expect(text).toContain('already bought, sold or paid for here');
    expect(text).toContain('the address, pincode, totals, GST and payment reference stay');
    expect(text).toContain('money is still owed to you or something you bought or sold here');
    expect(text).toContain('tell you what to settle first and how');
  });

  it('explains orders in full once ordering is on', async () => {
    const text = await pageText(true);
    expect(text).toContain('Orders, invoices and payment records.');
    expect(text).toContain('the delivery address, pincode, totals');
    expect(text).toContain('while an order is unpaid or on its way');
    expect(text).toContain('The buyer can cancel an unpaid order from their orders');
  });
});
