import { describe, expect, test, vi, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { ReceivedContactReveal } from '@buybuild/contracts/types';
import { ReceivedReveals } from '../features/account/components/ReceivedReveals';
import { BlockedPeople } from '../features/account/components/BlockedPeople';
import { ReportedPagesQueue } from '../features/admin/components/ReportedPagesQueue';
import { ReportOrBlock } from '../shared/components/ReportOrBlock';
import * as reveals from '../shared/api/reveals.api';
import * as blocks from '../shared/api/blocks.api';
import * as projects from '../shared/api/projects.api';
import { clearSession } from '../shared/stores/session.store';
import { signInAsBuyer } from './sessionTestUtils';

/** Blocking (App Review 1.2) from Leads, from a page, and the way back; and project and builder reports. */
const LEAD: ReceivedContactReveal = {
  id: '9b2f1c4e-0000-4000-8000-000000000001',
  kind: 'reveal',
  subjectType: 'listing',
  subjectCode: 'PROP-2026-000001',
  subjectName: '2 BHK near Vidyanagar',
  buyerName: 'Ravi',
  buyerPhone: '+919845012345',
  revealedAt: '2026-10-20T10:00:00.000Z',
  message: null,
  status: 'new',
};
const BLOCK = { id: '9b2f1c4e-0000-4000-8000-0000000000b1', label: 'Ravi', blockedAt: '2026-12-01T10:00:00.000Z' };

afterEach(() => {
  vi.restoreAllMocks();
  clearSession();
});

describe('Block this buyer, on Leads', () => {
  test('asks first, blocks the lead’s buyer, reloads Leads without them, and can undo', async () => {
    const fetchLeads = vi
      .spyOn(reveals, 'fetchReceivedReveals')
      .mockResolvedValueOnce([LEAD])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([LEAD]);
    const block = vi.spyOn(blocks, 'blockUser').mockResolvedValue(BLOCK);
    const unblock = vi.spyOn(blocks, 'unblockUser').mockResolvedValue();
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReceivedReveals />
      </MemoryRouter>,
    );

    await user.click(await screen.findByRole('button', { name: 'Block this buyer' }));
    expect(block).not.toHaveBeenCalled();
    expect(screen.getByText('Block Ravi?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Block' }));

    expect(block).toHaveBeenCalledWith({ from: 'lead', ref: LEAD.id });
    expect(await screen.findByRole('status')).toHaveTextContent('Blocked Ravi');
    await waitFor(() => expect(fetchLeads).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText('2 BHK near Vidyanagar')).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(unblock).toHaveBeenCalledWith(BLOCK.id);
    expect(await screen.findByText('2 BHK near Vidyanagar')).toBeInTheDocument();
  });
});

describe('Blocked people, in the profile', () => {
  test('loading, then each block with an Unblock that removes it', async () => {
    vi.spyOn(blocks, 'fetchBlockedPeople').mockResolvedValue([BLOCK]);
    const unblock = vi.spyOn(blocks, 'unblockUser').mockResolvedValue();
    const user = userEvent.setup();
    render(<BlockedPeople />);

    expect(screen.getByLabelText('Loading blocked people')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Unblock Ravi' }));
    expect(unblock).toHaveBeenCalledWith(BLOCK.id);
    expect(await screen.findByRole('status')).toHaveTextContent('Unblocked Ravi.');
    expect(screen.getByText(/You haven’t blocked anyone/)).toBeInTheDocument();
  });

  test('an error is shown, not an empty list', async () => {
    vi.spyOn(blocks, 'fetchBlockedPeople').mockRejectedValue(new Error('Could not load the people you blocked.'));
    render(<BlockedPeople />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load');
  });
});

describe('Report or block, on a page', () => {
  test('block only, for a business, sends what the visitor saw and offers undo', async () => {
    signInAsBuyer();
    const block = vi.spyOn(blocks, 'blockUser').mockResolvedValue({ ...BLOCK, label: 'Owner Plumbing' });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReportOrBlock noun="business" returnPath="/services/SRV-1" block={{ from: 'provider', ref: 'SRV-1', whom: 'this business' }} />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Block' }));
    await user.click(screen.getByRole('button', { name: 'Block' }));
    expect(block).toHaveBeenCalledWith({ from: 'provider', ref: 'SRV-1' });
    expect(await screen.findByRole('status')).toHaveTextContent('You blocked this business. They are not told.');
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  test('a project report sends the chosen reason', async () => {
    signInAsBuyer();
    const send = vi.fn().mockResolvedValue({ status: 'received' });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReportOrBlock
          noun="project"
          returnPath="/properties/projects/PRJ-1"
          report={{ reasons: [{ value: 'not_genuine', label: 'Not genuine', hint: '' }], send }}
          block={{ from: 'project', ref: 'PRJ-1', whom: 'this builder' }}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Report or block' }));
    await user.click(screen.getByRole('button', { name: 'Report this project' }));
    await user.click(screen.getByRole('radio', { name: /Not genuine/ }));
    await user.click(screen.getByRole('button', { name: 'Send report' }));
    expect(send).toHaveBeenCalledWith({ reason: 'not_genuine' });
    expect(await screen.findByRole('status')).toHaveTextContent('our team will check this project');
  });
});

describe('reported projects and builders, for staff', () => {
  const REPORTED = {
    subjectType: 'builder' as const,
    subjectId: '9b2f1c4e-0000-4000-8000-0000000000c1',
    code: 'sky-homes',
    name: 'Sky Homes',
    openReports: 2,
    reasons: { wrong_info: 0, not_genuine: 2, abusive: 0 },
    notes: ['Fake RERA'],
    firstReportedAt: '2026-11-15T10:00:00.000Z',
  };

  test('shows why, links to the page, and dismissing closes it', async () => {
    vi.spyOn(projects, 'fetchReportedPages').mockResolvedValue([REPORTED]);
    const resolve = vi.spyOn(projects, 'resolvePageReports').mockResolvedValue({ reportsClosed: 2 });
    const user = userEvent.setup();
    render(<ReportedPagesQueue />);

    const row = (await screen.findByRole('link', { name: 'Sky Homes' })).closest('li') as HTMLElement;
    expect(within(row).getByRole('link', { name: 'Sky Homes' })).toHaveAttribute('href', '/properties/builders/sky-homes');
    expect(within(row).getByText('Not genuine: 2')).toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: 'Take down' })).not.toBeInTheDocument();

    await user.click(within(row).getByRole('button', { name: 'Dismiss' }));
    expect(resolve).toHaveBeenCalledWith({ subjectType: 'builder', subjectId: REPORTED.subjectId, decision: 'dismiss' });
    expect(await screen.findByRole('status')).toHaveTextContent('Reports on Sky Homes dismissed.');
  });
});
