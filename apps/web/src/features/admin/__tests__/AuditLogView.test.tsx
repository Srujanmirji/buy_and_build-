import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// Auto-mocked rather than a hand-listed factory: naming exports by hand is how
// a new export ends up as `undefined` inside the component under test.
vi.mock('../admin.api');

import { fetchAuditLog } from '../admin.api';
import { AuditLogView } from '../components/AuditLogView';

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
});
