import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import * as orders from '../../../shared/api/orders.api';
import * as reveals from '../../../shared/api/reveals.api';
import { OrderHistory } from '../components/OrderHistory';
import { RevealedContacts } from '../components/RevealedContacts';

afterEach(() => vi.restoreAllMocks());

describe('an empty account list offers the step that fills it', () => {
  test('contacts', async () => {
    vi.spyOn(reveals, 'fetchContactReveals').mockResolvedValue({
      items: [],
      revealsRemaining: 5,
      monthlyQuota: 5,
      resetsAt: null,
    } as unknown as Awaited<ReturnType<typeof reveals.fetchContactReveals>>);
    render(
      <MemoryRouter>
        <RevealedContacts />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('link', { name: 'Browse properties' })).toHaveAttribute(
      'href',
      '/properties',
    );
  });

  test('orders', async () => {
    vi.spyOn(orders, 'fetchMyOrders').mockResolvedValue([]);
    render(
      <MemoryRouter>
        <OrderHistory />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('link', { name: 'Browse materials' })).toHaveAttribute(
      'href',
      '/materials',
    );
  });
});
