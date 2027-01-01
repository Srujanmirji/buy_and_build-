import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OrderingSettingsView } from '../components/OrderingSettingsView';
import { visibleNavSections } from '../staff-permissions';

const api = vi.hoisted(() => ({ fetchAdminOrdering: vi.fn(), saveAdminOrdering: vi.fn() }));
vi.mock('../admin.api', () => api);

const setting = (over = {}) => ({
  isOpen: false,
  isPaymentReady: true,
  updatedAt: '2027-01-01T00:00:00.000Z',
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchAdminOrdering.mockResolvedValue(setting());
  api.saveAdminOrdering.mockImplementation(async ({ isOpen }: { isOpen: boolean }) => setting({ isOpen }));
});

describe('the online ordering switch', () => {
  it('asks before turning ordering on, and cancelling changes nothing', async () => {
    const user = userEvent.setup();
    render(<OrderingSettingsView />);
    await user.click(await screen.findByRole('button', { name: 'Turn ordering on' }));

    expect(screen.getByText(/cart and delivery appear on the website/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(api.saveAdminOrdering).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Turn ordering on' }));
    await user.click(screen.getByRole('button', { name: 'Yes, turn it on' }));
    expect(api.saveAdminOrdering).toHaveBeenCalledWith({ isOpen: true });
    expect(await screen.findByText('Ordering is on')).toBeInTheDocument();
  });

  it('turns ordering off again', async () => {
    const user = userEvent.setup();
    api.fetchAdminOrdering.mockResolvedValue(setting({ isOpen: true }));
    render(<OrderingSettingsView />);
    await user.click(await screen.findByRole('button', { name: 'Turn ordering off' }));
    await user.click(screen.getByRole('button', { name: 'Yes, turn it off' }));

    expect(api.saveAdminOrdering).toHaveBeenCalledWith({ isOpen: false });
    expect(await screen.findByText('Ordering is off')).toBeInTheDocument();
  });

  it('cannot be turned on until online payment is set up, and says why', async () => {
    api.fetchAdminOrdering.mockResolvedValue(setting({ isPaymentReady: false }));
    render(<OrderingSettingsView />);

    expect(await screen.findByText(/Cashfree\) is not set up/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Turn ordering on' })).toBeDisabled();
  });

  it('shows a refused change and keeps the old setting', async () => {
    const user = userEvent.setup();
    api.saveAdminOrdering.mockRejectedValue(new Error('Sign in again to do this.'));
    render(<OrderingSettingsView />);
    await user.click(await screen.findByRole('button', { name: 'Turn ordering on' }));
    await user.click(screen.getByRole('button', { name: 'Yes, turn it on' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Sign in again to do this.');
    expect(screen.getByText('Ordering is off')).toBeInTheDocument();
  });

  it('offers to try again when it cannot be loaded', async () => {
    const user = userEvent.setup();
    api.fetchAdminOrdering.mockRejectedValueOnce(new Error('Could not load.'));
    render(<OrderingSettingsView />);
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Ordering is off')).toBeInTheDocument();
  });

  it('is in the head admin’s menu only', () => {
    const has = (roles: Parameters<typeof visibleNavSections>[0]) =>
      visibleNavSections(roles).some((section) => section.items.some((item) => item.id === 'ordering'));
    expect(has(['head_admin'])).toBe(true);
    expect(has(['finance', 'catalogue_ops', 'support', 'moderator', 'verifier'])).toBe(false);
  });
});
