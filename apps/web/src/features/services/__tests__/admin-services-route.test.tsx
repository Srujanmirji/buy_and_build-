import type { StaffRole } from '@buybuild/contracts/types';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { clearSession, setSession } from '../../../shared/stores/session.store';
import AdminServicesPage from '../routes/AdminServicesPage';
import { mutateService, serviceCall, workspace } from '../services.api';
vi.mock('../services.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services.api')>()),
  workspace: vi.fn().mockResolvedValue({ requests: [], jobs: [], offerings: [] }),
  mutateService: vi.fn().mockResolvedValue({}),
  serviceCall: vi.fn(async (path: string) =>
    path === '/admin/catalogue' ? { categories: [], services: [] } : [],
  ),
}));
it('keeps the admin route in operations mode with private provider enquiry controls', async () => {
  render(
    <MemoryRouter>
      <AdminServicesPage />
    </MemoryRouter>,
  );
  expect(await screen.findByRole('heading', { name: 'Service operations' })).toBeInTheDocument();
  expect(
    await screen.findByRole('heading', { name: 'Service provider enquiries' }),
  ).toBeInTheDocument();
  expect(workspace).toHaveBeenCalledWith(true);
  expect(
    screen.queryByRole('heading', { name: 'My service requests & jobs' }),
  ).not.toBeInTheDocument();
});

/**
 * What each role may read, as the API's services-staff-roles.routes.test.ts has
 * it. One refused call used to blank the page for everyone but a head admin.
 */
describe('the sections each staff role is shown', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    cleanup();
    clearSession();
  });

  const openAs = (role: StaffRole) => {
    setSession(
      { id: 'staff-1', name: 'Staff', phone: '+919800000001', isOnboarded: true },
      'admin',
      [role],
    );
    render(
      <MemoryRouter>
        <AdminServicesPage />
      </MemoryRouter>,
    );
  };

  it.each([
    [
      'head_admin',
      ['/admin/catalogue', '/admin/enquiries', '/admin/providers'],
      true,
      ['Requests & quotations', 'Service provider enquiries', 'Provider review', 'Service catalogue'],
    ],
    ['moderator', ['/admin/providers'], false, ['Provider review']],
    ['verifier', ['/admin/providers'], false, ['Services businesses']],
    [
      'catalogue_ops',
      ['/admin/catalogue', '/admin/enquiries'],
      true,
      ['Requests & quotations', 'Service provider enquiries', 'Service catalogue'],
    ],
    ['support', [], true, ['Requests & quotations']],
  ] as const)('%s asks only for what the server allows', async (role, paths, readsWork, shown) => {
    openAs(role);

    for (const name of shown) expect(await screen.findByRole('heading', { name })).toBeInTheDocument();
    await waitFor(() =>
      expect(vi.mocked(serviceCall).mock.calls.map(([path]) => path).sort()).toEqual([...paths]),
    );
    expect(vi.mocked(workspace).mock.calls.length > 0).toBe(readsWork);
    const headings = ['Requests & quotations', 'Service provider enquiries', 'Provider review', 'Service catalogue', 'Services businesses'];
    for (const name of headings.filter((heading) => !(shown as readonly string[]).includes(heading)))
      expect(screen.queryByRole('heading', { name })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a moderator’s decision saves without re-reading work they may not see', async () => {
    vi.mocked(serviceCall).mockResolvedValue([
      {
        id: '9b2f1c4e-0000-4000-8000-0000000000e1',
        listingCode: 'SRV-2026-000001',
        businessName: 'Hubli Plumbing Works',
        category: 'plumbers',
        city: 'Dharwad',
        status: 'published',
        isVerified: false,
        reviewerFeedback: null,
        editedSinceReview: false,
        pendingCheckCount: 0,
      },
    ]);
    openAs('moderator');
    const user = userEvent.setup();

    await user.selectOptions(await screen.findByLabelText('Visibility'), 'paused');
    await user.type(screen.getByLabelText('Review reason'), 'Reported by several customers.');
    await user.click(screen.getByRole('button', { name: 'Save review' }));

    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(mutateService).toHaveBeenCalledWith(
      '/admin/providers/9b2f1c4e-0000-4000-8000-0000000000e1',
      { status: 'paused', reason: 'Reported by several customers.' },
      'PUT',
    );
    expect(workspace).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
