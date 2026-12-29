import { render as bareRender, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../admin.api');

import {
  fetchAdminUsers,
  fetchSellers,
  setSellerStatus,
  setUserBlocked,
  setUserStaffRoles,
} from '../admin.api';
import { UsersManager } from '../components/UsersManager';
import { SellersView } from '../components/SellersView';

const render = (ui: React.ReactElement) => bareRender(ui, { wrapper: MemoryRouter });

const BUYER = {
  id: 'u-buyer',
  phone: '+919800001111',
  fullName: 'Ramesh Buyer',
  role: 'buyer' as const,
  staffRoles: [] as ('head_admin' | 'finance' | 'moderator' | 'verifier' | 'catalogue_ops' | 'support')[],
  isProtectedHeadAdmin: false,
  city: 'Bengaluru',
  isOnboarded: true,
  disabledAt: null,
  blockedAt: null,
  blockedReason: null,
  createdAt: '2026-08-01T00:00:00.000Z',
  listingCount: 1,
  providerCount: 0,
  orderCount: 2,
};

const OWNER = {
  ...BUYER,
  id: 'u-owner',
  phone: '+919800099999',
  fullName: 'Platform Owner',
  role: 'admin' as const,
  staffRoles: ['head_admin' as const] as ('head_admin' | 'finance' | 'moderator' | 'verifier' | 'catalogue_ops' | 'support')[],
  isProtectedHeadAdmin: true,
};

const SELLER = {
  id: 's-1',
  businessName: 'Apex Cement Co',
  gstin: '29ABCDE1234F1Z5',
  status: 'active' as const,
  commissionBp: 250,
  pincodeCount: 5,
  offerCount: 10,
  canSell: true,
  newEnquiryCount: 0,
  oldestNewEnquiryAt: null,
  createdAt: '2026-08-01T00:00:00.000Z',
};

describe('UsersManager & SellersView role-based controls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchAdminUsers).mockResolvedValue([BUYER, OWNER]);
    vi.mocked(fetchSellers).mockResolvedValue([SELLER]);
  });

  it('support can block a buyer with a reason, cannot disable or edit staff roles, and cannot block staff', async () => {
    const user = userEvent.setup();
    vi.mocked(setUserBlocked).mockResolvedValue({
      id: BUYER.id,
      blockedAt: '2026-09-01T00:00:00.000Z',
      blockedReason: 'Spam listings',
    });

    render(<UsersManager staffRoles={['support']} />);
    await screen.findByText('Ramesh Buyer');

    // Support never sees Disable or Staff roles
    expect(screen.queryByRole('button', { name: 'Disable' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Staff roles' })).not.toBeInTheDocument();

    // Only one Block button (for buyer, not for Asha Testuser staff)
    const blockButtons = screen.getAllByRole('button', { name: 'Block' });
    expect(blockButtons).toHaveLength(1);

    await user.click(blockButtons[0]!);
    await user.type(screen.getByPlaceholderText(/Spam listings/i), 'Spam listings');
    await user.click(screen.getByRole('button', { name: 'Confirm block' }));

    await waitFor(() =>
      expect(vi.mocked(setUserBlocked)).toHaveBeenCalledWith(BUYER.id, {
        isBlocked: true,
        reason: 'Spam listings',
      }),
    );
  });

  it('head_admin can assign multi-roles and protected owner never shows Disable', async () => {
    const user = userEvent.setup();
    vi.mocked(setUserStaffRoles).mockResolvedValue({
      id: BUYER.id,
      staffRoles: ['finance', 'moderator'],
    });

    render(<UsersManager staffRoles={['head_admin']} />);
    await screen.findByText('Platform Owner');

    expect(screen.getByText('Protected Owner')).toBeInTheDocument();
    // Only buyer has Disable; protected head_admin does not
    expect(screen.getAllByRole('button', { name: 'Disable' })).toHaveLength(1);

    const staffRoleButtons = screen.getAllByRole('button', { name: 'Staff roles' });
    await user.click(staffRoleButtons[0]!);
    await user.click(screen.getByLabelText(/Finance & Payouts/i));
    await user.click(screen.getByLabelText(/Moderation & Trust/i));
    await user.click(screen.getByRole('button', { name: 'Save roles' }));

    await waitFor(() =>
      expect(vi.mocked(setUserStaffRoles)).toHaveBeenCalledWith(BUYER.id, ['finance', 'moderator']),
    );
  });

  it('finance sees read-only commission and no Suspend on SellersView; moderator can Suspend but cannot edit commission', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<SellersView staffRoles={['finance']} />);
    await screen.findByText('Apex Cement Co');

    expect(screen.queryByRole('button', { name: 'Save rate' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Suspend' })).not.toBeInTheDocument();
    expect(screen.getByText(/2\.5%/)).toBeInTheDocument();
    expect(screen.getByText(/Head Admin only/i)).toBeInTheDocument();

    vi.mocked(setSellerStatus).mockResolvedValue({
      id: SELLER.id,
      businessName: SELLER.businessName,
      status: 'suspended',
      reason: 'Fake stock claims',
    });

    rerender(<SellersView staffRoles={['moderator']} />);
    expect(screen.queryByRole('button', { name: 'Save rate' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Suspend' }));
    await user.type(screen.getByPlaceholderText(/Repeated late deliveries/i), 'Fake stock claims');
    await user.click(screen.getByRole('button', { name: 'Confirm suspend' }));

    await waitFor(() =>
      expect(vi.mocked(setSellerStatus)).toHaveBeenCalledWith(SELLER.id, {
        status: 'suspended',
        reason: 'Fake stock claims',
      }),
    );
  });
});
