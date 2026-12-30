import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminMembershipList } from '@buybuild/contracts/types';

vi.mock('../admin.api');

import { fetchAdminMemberships } from '../admin.api';
import { MembershipsView } from '../components/MembershipsView';
import { allowedTabsForRoles } from '../staff-permissions';

const LIST: AdminMembershipList = {
  counts: [
    { gateway: 'apple', status: 'active', count: 2 },
    { gateway: 'play', status: 'cancelled', count: 1 },
  ],
  rows: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      userId: '22222222-2222-4222-8222-222222222222',
      fullName: 'Asha Rao',
      phone: '+919800000001',
      plan: 'viewer',
      gateway: 'apple',
      status: 'active',
      isEntitled: true,
      pricePaise: 49_900,
      currentPeriodEnd: '2027-02-01T00:00:00.000Z',
      cancelRequestedAt: null,
      createdAt: '2027-01-01T00:00:00.000Z',
    },
  ],
};

function Where() {
  return <p data-testid="where">{useLocation().search}</p>;
}
const show = (url = '/') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <MembershipsView />
      <Where />
    </MemoryRouter>,
  );

describe('MembershipsView', () => {
  beforeEach(() => vi.mocked(fetchAdminMemberships).mockReset());

  it('shows loading, then the totals by store and each member with store, state and price', async () => {
    vi.mocked(fetchAdminMemberships).mockResolvedValue(LIST);
    show();
    expect(screen.getByText('Loading memberships…')).toBeTruthy();

    const row = (await screen.findByText('Asha Rao')).closest('tr') as HTMLElement;
    expect(within(row).getByText('App Store')).toBeTruthy();
    expect(within(row).getByText('A member now')).toBeTruthy();
    expect(within(row).getByText('₹499')).toBeTruthy();
    expect(screen.getByText('2 active')).toBeTruthy();
  });

  it('searches by what was typed without putting it in the address', async () => {
    vi.mocked(fetchAdminMemberships).mockResolvedValue(LIST);
    show('/?gateway=apple');
    await screen.findByText('Asha Rao');

    const box = screen.getByLabelText('Name or phone');
    fireEvent.change(box, { target: { value: '98000 00001' } });
    fireEvent.keyDown(box, { key: 'Enter' });

    await waitFor(() =>
      expect(fetchAdminMemberships).toHaveBeenLastCalledWith(
        expect.objectContaining({ gateway: 'apple', q: '98000 00001' }),
      ),
    );
    expect(screen.getByTestId('where').textContent).toBe('?gateway=apple');

    fireEvent.change(screen.getByLabelText('Plan'), { target: { value: 'owner' } });
    await waitFor(() =>
      expect(fetchAdminMemberships).toHaveBeenLastCalledWith(
        expect.objectContaining({ plan: 'owner', q: '98000 00001' }),
      ),
    );
    expect(screen.getByTestId('where').textContent).not.toContain('98000');
  });

  it('asks for what the address says, and a filter change goes into the address', async () => {
    vi.mocked(fetchAdminMemberships).mockResolvedValue(LIST);
    show('/?gateway=apple');
    await screen.findByText('Asha Rao');
    expect(fetchAdminMemberships).toHaveBeenCalledWith(expect.objectContaining({ gateway: 'apple' }));

    fireEvent.change(screen.getByLabelText('Plan'), { target: { value: 'owner' } });
    await waitFor(() => expect(screen.getByTestId('where').textContent).toContain('plan=owner'));
    expect(screen.getByTestId('where').textContent).toContain('gateway=apple');
  });

  it('says so when nothing matches, and when it could not load, with a retry', async () => {
    vi.mocked(fetchAdminMemberships).mockResolvedValueOnce({ counts: [], rows: [] });
    show('/?q=zzz');
    expect(await screen.findByText('No membership matches these filters.')).toBeTruthy();

    vi.mocked(fetchAdminMemberships).mockRejectedValueOnce(new Error('Down'));
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Down');

    vi.mocked(fetchAdminMemberships).mockResolvedValueOnce(LIST);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Asha Rao')).toBeTruthy();
  });

  it('is a tab for support and head admin, not for other staff', () => {
    expect(allowedTabsForRoles(['support'])).toContain('memberships');
    expect(allowedTabsForRoles(['head_admin'])).toContain('memberships');
    expect(allowedTabsForRoles(['moderator'])).not.toContain('memberships');
  });
});
