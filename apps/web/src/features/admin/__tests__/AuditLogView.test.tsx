import { fireEvent, render as bareRender, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

// Auto-mocked rather than a hand-listed factory: naming exports by hand is how
// a new export ends up as `undefined` inside the component under test.
vi.mock('../admin.api');

import { fetchAuditLog } from '../admin.api';
import { AUDIT_ACTION_FILTERS, auditActionLabel } from '../audit-labels';
import { AuditLogView } from '../components/AuditLogView';

const render = (ui: React.ReactElement) => bareRender(ui, { wrapper: MemoryRouter });

const entry = {
  id: 'e1',
  action: 'withdrawal.paid',
  subjectType: 'withdrawal',
  subjectId: 'w-77',
  actorName: 'Priya Kulkarni',
  actorPhone: '+919845000000',
  detail: { amountPaise: 250000 },
  createdAt: '2026-08-22T04:26:16.000Z',
};

describe('AuditLogView', () => {
  it('shows who did what, from the server', async () => {
    vi.mocked(fetchAuditLog).mockResolvedValue([entry]);
    render(<AuditLogView />);

    expect(await screen.findByText('Paid a withdrawal')).toBeInTheDocument();
    expect(screen.getByText(/Priya Kulkarni/)).toBeInTheDocument();
    expect(screen.getByText(/w-77/)).toBeInTheDocument();
  });

  // The bug this replaced: a hard-coded feed that named people who did not
  // exist. An empty log must read as empty, never as invented history.
  it('says nothing is recorded rather than inventing entries', async () => {
    vi.mocked(fetchAuditLog).mockResolvedValue([]);
    render(<AuditLogView />);

    expect(await screen.findByTestId('audit-log-empty')).toBeInTheDocument();
    expect(screen.queryByText(/Sarah Jenkins/)).not.toBeInTheDocument();
  });

  it('surfaces a load failure instead of showing a blank log', async () => {
    vi.mocked(fetchAuditLog).mockImplementation(async () => {
      throw new Error('Admin access required.');
    });
    render(<AuditLogView />);

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Admin access required.'));
  });

  it('says no entry matches when a filter is on, not that nothing was ever recorded', async () => {
    vi.mocked(fetchAuditLog).mockResolvedValue([]);
    render(<AuditLogView />);

    expect(await screen.findByText('Nothing recorded yet.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filter by action'), { target: { value: 'payouts.' } });

    expect(await screen.findByText('No entries match this filter.')).toBeInTheDocument();
    expect(screen.queryByText('Nothing recorded yet.')).not.toBeInTheDocument();
    expect(fetchAuditLog).toHaveBeenLastCalledWith(expect.objectContaining({ action: 'payouts.' }));
  });

  // The action names the API writes, matched by prefix as AuditRepository.list does.
  it.each([
    ['Seller payouts', ['payouts.recorded', 'payouts.hold_days_set']],
    ['Sellers', ['seller.commission_set', 'seller.suspended', 'seller_application.approved']],
    ['Agent applications', ['agent_application.approved', 'agent_application.rera_verified']],
    ['Identity documents opened', ['kyc.documents_listed', 'kyc.document_viewed']],
    ['Support tickets', ['support_ticket.answered']],
    ['Service catalogue & businesses', ['service.created', 'service.provider_reviewed']],
    ['Service business checks & reports', ['provider.check_approved', 'provider.reports_dismissed']],
    ['Delivery areas', ['delivery_area.changed', 'delivery_area.removed']],
  ])('the %s filter finds the actions it is named for', (label, actions) => {
    const filter = AUDIT_ACTION_FILTERS.find((option) => option.label === label);
    for (const action of actions) expect(action.startsWith(filter?.prefix ?? 'missing')).toBe(true);
  });

  it('asks for a staff name once after typing stops, not on every key', async () => {
    vi.mocked(fetchAuditLog).mockReset().mockResolvedValue([]);
    render(<AuditLogView />);

    const box = screen.getByLabelText('Filter by actor');
    for (const value of ['a', 'as', 'ash']) fireEvent.change(box, { target: { value } });

    await waitFor(() =>
      expect(fetchAuditLog).toHaveBeenLastCalledWith(expect.objectContaining({ actor: 'ash' })),
    );
    expect(fetchAuditLog).toHaveBeenCalledTimes(2);
  });
});

describe('the words for a recorded action', () => {
  it('never calls a builder or an agent verified', () => {
    // The names the API records, not ones made up here.
    expect(auditActionLabel('builder.verified')).toBe('Builder registration marked as seen');
    expect(auditActionLabel('builder.unverified')).toBe('Builder registration no longer marked as seen');
    expect(auditActionLabel('agent_application.designation_granted')).toBe('Checked by Buy N Build badge granted');
    expect(auditActionLabel('agent_application.designation_revoked')).toBe('Checked by Buy N Build badge revoked');
  });
});
