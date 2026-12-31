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
import * as reports from '../shared/api/reports.api';
import { ReportMaterial } from '../features/materials/components/ReportMaterial';
import { ReportProvider } from '../features/services/components/ReportProvider';
import { clearSession } from '../shared/stores/session.store';
import { signInAsBuyer } from './sessionTestUtils';

/** Blocking (App Review 1.2) from Leads, from a page, and the way back; and reports on projects, builders, materials and businesses. */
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
    expect(screen.getByRole('group', { name: 'Block Ravi?' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Block this buyer' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(block).not.toHaveBeenCalled();
    expect(screen.getByText('Block Ravi?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Block' }));

    expect(block).toHaveBeenCalledWith({ from: 'lead', ref: LEAD.id });
    expect(await screen.findByRole('status')).toHaveTextContent('Blocked Ravi');
    expect(screen.getByRole('status')).toHaveFocus();
    await waitFor(() => expect(fetchLeads).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText('2 BHK near Vidyanagar')).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(unblock).toHaveBeenCalledWith(BLOCK.id);
    expect(await screen.findByText('2 BHK near Vidyanagar')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveFocus();
  });

  test('a second block, with no Undo in between, takes focus to its own result', async () => {
    const asha = { ...LEAD, id: '9b2f1c4e-0000-4000-8000-000000000002', buyerName: 'Asha' };
    vi.spyOn(reveals, 'fetchReceivedReveals')
      .mockResolvedValueOnce([LEAD, asha])
      .mockResolvedValueOnce([asha])
      .mockResolvedValueOnce([]);
    vi.spyOn(blocks, 'blockUser')
      .mockResolvedValueOnce(BLOCK)
      .mockResolvedValueOnce({ ...BLOCK, id: '9b2f1c4e-0000-4000-8000-0000000000b2', label: 'Asha' });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReceivedReveals />
      </MemoryRouter>,
    );

    await user.click((await screen.findAllByRole('button', { name: 'Block this buyer' }))[0]!);
    await user.click(screen.getByRole('button', { name: 'Block' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Blocked Ravi'));
    expect(screen.getByRole('status')).toHaveFocus();

    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Block this buyer' })).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: 'Block this buyer' }));
    await user.click(screen.getByRole('button', { name: 'Block' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Blocked Asha'));
    expect(screen.getByRole('status')).toHaveFocus();
  });
});

describe('Report, on Leads', () => {
  test('sits beside Block, names the lead, and sends the report without blocking', async () => {
    signInAsBuyer();
    vi.spyOn(reveals, 'fetchReceivedReveals').mockResolvedValue([LEAD]);
    const send = vi.spyOn(reports, 'reportLead').mockResolvedValue({ status: 'received' });
    const block = vi.spyOn(blocks, 'blockUser');
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReceivedReveals />
      </MemoryRouter>,
    );

    await user.click(await screen.findByRole('button', { name: 'Report: Ravi, 2 BHK near Vidyanagar' }));
    await user.click(screen.getByRole('radio', { name: /Not genuine/ }));
    await user.click(screen.getByRole('button', { name: /^Send report/ }));
    expect(send).toHaveBeenCalledWith(LEAD.id, { reason: 'not_genuine' });
    expect(await screen.findByText('Thanks — our team will check this lead.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Block this buyer' })).toBeInTheDocument();
    expect(block).not.toHaveBeenCalled();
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
    await waitFor(() => expect(screen.getByRole('status')).toHaveFocus());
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

  test('a material is report-only, and its report goes to the catalogue', async () => {
    signInAsBuyer();
    const send = vi.spyOn(reports, 'reportMaterial').mockResolvedValue({ status: 'received' });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReportMaterial skuCode="mat-101" />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Report' }));
    expect(screen.queryByRole('button', { name: /Block/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Wrong details/ }));
    await user.click(screen.getByRole('button', { name: 'Send report' }));
    expect(send).toHaveBeenCalledWith('mat-101', { reason: 'wrong_info' });
    expect(await screen.findByRole('status')).toHaveTextContent('our team will check this material');
    expect(screen.queryByRole('button', { name: /Report|Block/ })).not.toBeInTheDocument();
  });

  test('a business can be reported, and a second report says so', async () => {
    signInAsBuyer();
    const send = vi.spyOn(reports, 'reportProvider').mockResolvedValue({ status: 'already_reported' });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ReportProvider listingCode="SRV-1" />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Report or block' }));
    await user.click(screen.getByRole('button', { name: 'Report this business' }));
    await user.click(screen.getByRole('radio', { name: /Abusive or spam/ }));
    await user.click(screen.getByRole('button', { name: 'Send report' }));
    expect(send).toHaveBeenCalledWith('SRV-1', { reason: 'abusive' });
    expect(await screen.findByRole('status')).toHaveTextContent('You have already reported this business');
  });

  test('focus goes into each panel, back to the button on Cancel or Escape, and to the result', async () => {
    signInAsBuyer();
    const send = vi.fn().mockResolvedValue({ status: 'received' });
    vi.spyOn(blocks, 'blockUser').mockResolvedValue({ ...BLOCK, label: 'Sky Homes' });
    vi.spyOn(blocks, 'unblockUser').mockResolvedValue();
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
    // Nothing is moved until the control is used: a page can have twenty of these.
    expect(document.body).toHaveFocus();
    const trigger = () => screen.getByRole('button', { name: 'Report or block' });

    await user.tab();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('group', { name: 'Report or block' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(trigger()).toHaveFocus();

    await user.keyboard('{Enter}');
    await user.click(screen.getByRole('button', { name: 'Report this project' }));
    const form = screen.getByRole('form', { name: 'What is wrong with this project?' });
    expect(form).toHaveFocus();
    await user.click(within(form).getByRole('button', { name: 'Cancel' }));
    expect(trigger()).toHaveFocus();

    // Block, then report: the line from the first must not take focus out of the second.
    await user.keyboard('{Enter}');
    await user.click(screen.getByRole('button', { name: 'Block this builder' }));
    expect(screen.getByRole('group', { name: 'Block this builder?' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Block' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Report' }));
    expect(screen.getByRole('form')).toHaveFocus();
    // Escape works from a field too, not only from the panel itself.
    await user.click(screen.getByRole('textbox'));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Report' })).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.click(screen.getByRole('radio', { name: /Not genuine/ }));
    await user.click(screen.getByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('our team will check'));
    await waitFor(() => expect(screen.getByRole('status')).toHaveFocus());

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Unblocked this builder.'));
    await waitFor(() => expect(screen.getByRole('status')).toHaveFocus());
  });

  test('signed out, a material asks to sign in to report', () => {
    render(
      <MemoryRouter>
        <ReportMaterial skuCode="mat-101" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Sign in to report' })).toHaveAttribute(
      'href',
      `/auth?redirect=${encodeURIComponent('/materials/mat-101#report')}`,
    );
  });
});

describe('reported pages, for staff', () => {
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
    vi.spyOn(reports, 'fetchReportedSubjects').mockResolvedValue([]);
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

  const MATERIAL = {
    ...REPORTED,
    subjectType: 'material' as const,
    subjectId: '9b2f1c4e-0000-4000-8000-0000000000d1',
    code: 'mat-101',
    name: 'UltraTech Cement',
    openReports: 3,
    notes: [],
  };
  const BUSINESS = {
    ...REPORTED,
    subjectType: 'provider' as const,
    subjectId: '9b2f1c4e-0000-4000-8000-0000000000e1',
    code: 'SRV-2026-000001',
    name: 'Hubli Plumbing Works',
    openReports: 1,
    notes: [],
  };

  test('materials and businesses sit in the same queue, most-reported first, linked to their pages', async () => {
    vi.spyOn(projects, 'fetchReportedPages').mockResolvedValue([REPORTED]);
    vi.spyOn(reports, 'fetchReportedSubjects').mockImplementation(async (kind) => (kind === 'material' ? [MATERIAL] : kind === 'provider' ? [BUSINESS] : []));
    const resolve = vi.spyOn(reports, 'resolveSubjectReports').mockResolvedValue({ reportsClosed: 3 });
    const user = userEvent.setup();
    render(<ReportedPagesQueue />);

    const links = await screen.findAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['UltraTech Cement', 'Sky Homes', 'Hubli Plumbing Works']);
    expect(links[0]).toHaveAttribute('href', '/materials/mat-101');
    expect(links[2]).toHaveAttribute('href', '/services/SRV-2026-000001');

    const material = links[0]!.closest('li') as HTMLElement;
    expect(within(material).getByText('Material')).toBeInTheDocument();
    await user.click(within(material).getByRole('button', { name: 'Dismiss' }));
    expect(resolve).toHaveBeenCalledWith('material', { subjectId: MATERIAL.subjectId, decision: 'dismiss' });
    expect(await screen.findByRole('status')).toHaveTextContent('Reports on UltraTech Cement dismissed.');
    expect(screen.queryByRole('link', { name: 'UltraTech Cement' })).not.toBeInTheDocument();
  });

  test('a business can be taken down with a reason its owner sees', async () => {
    const resolve = vi.spyOn(reports, 'resolveSubjectReports').mockResolvedValue({ reportsClosed: 1 });
    vi.spyOn(projects, 'fetchReportedPages').mockResolvedValue([]);
    vi.spyOn(reports, 'fetchReportedSubjects').mockImplementation(async (kind) =>
      // Closed reports leave the list, as on the server.
      kind === 'provider' && resolve.mock.calls.length === 0 ? [BUSINESS] : [],
    );
    const user = userEvent.setup();
    render(<ReportedPagesQueue />);

    const row = (await screen.findByRole('link', { name: 'Hubli Plumbing Works' })).closest('li') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: 'Take down' }));
    const dialog = screen.getByRole('dialog', { name: 'Take down Hubli Plumbing Works' });
    const reason = within(dialog).getByLabelText('Reason the owner will see');
    await user.type(reason, 'short');
    await user.click(within(dialog).getByRole('button', { name: 'Take down' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Write at least 10 characters.');
    expect(reason).toHaveValue('short');
    expect(resolve).not.toHaveBeenCalled();
    await user.clear(reason);
    await user.type(reason, 'Threatening customers on calls');
    await user.click(within(dialog).getByRole('button', { name: 'Take down' }));
    expect(resolve).toHaveBeenCalledWith('provider', {
      subjectId: BUSINESS.subjectId,
      decision: 'take_down',
      reason: 'Threatening customers on calls',
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Hubli Plumbing Works taken down. It is paused');
    await waitFor(() => expect(screen.getByRole('status')).toHaveFocus());
  });

  test('a queue that fails is named, does not hide the others, and can be tried again', async () => {
    vi.spyOn(projects, 'fetchReportedPages').mockResolvedValue([]);
    const fetchSubjects = vi.spyOn(reports, 'fetchReportedSubjects').mockImplementation(async (kind) => {
      if (kind === 'lead') throw new Error('The server returned an unexpected response.');
      return kind === 'material' ? [MATERIAL] : [];
    });
    const user = userEvent.setup();
    render(<ReportedPagesQueue />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Leads: The server returned an unexpected response.');
    expect(screen.getByRole('link', { name: 'UltraTech Cement' })).toBeInTheDocument();

    fetchSubjects.mockResolvedValue([]);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Nothing reported.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('a failed load is shown, not an empty queue', async () => {
    vi.spyOn(projects, 'fetchReportedPages').mockResolvedValue([]);
    vi.spyOn(reports, 'fetchReportedSubjects').mockRejectedValue(new Error('Could not load reported materials.'));
    render(<ReportedPagesQueue />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load reported materials.');
    expect(screen.queryByText('Nothing reported.')).not.toBeInTheDocument();
  });
});

describe('reported shops, for staff', () => {
  test('are queued, and a take-down goes to the seller path', async () => {
    const shop = {
      subjectType: 'seller' as const,
      subjectId: '9b2f1c4e-0000-4000-8000-000000000099',
      code: '9b2f1c4e-0000-4000-8000-000000000099',
      name: 'Hubli Building Mart',
      openReports: 1,
      reasons: { wrong_info: 0, not_genuine: 1, abusive: 0 },
      notes: [],
      firstReportedAt: '2026-12-25T10:00:00.000Z',
    };
    vi.spyOn(projects, 'fetchReportedPages').mockResolvedValue([]);
    vi.spyOn(reports, 'fetchReportedSubjects').mockImplementation(async (kind) => (kind === 'seller' ? [shop] : []));
    const resolve = vi.spyOn(reports, 'resolveSubjectReports').mockResolvedValue({ reportsClosed: 1 });
    const user = userEvent.setup();
    render(<ReportedPagesQueue />);

    await user.click(await screen.findByRole('button', { name: 'Take down' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Reason, kept in the audit log'), 'Takes money and never delivers');
    await user.click(within(dialog).getByRole('button', { name: 'Take down' }));

    expect(resolve).toHaveBeenCalledWith('seller', {
      subjectId: shop.subjectId,
      decision: 'take_down',
      reason: 'Takes money and never delivers',
    });
  });
});

describe('reported requirements, responses and leads, for staff', () => {
  const reported = (subjectType: 'requirement' | 'response' | 'lead', name: string, extra: object = {}) => ({
    subjectType,
    subjectId: `9b2f1c4e-0000-4000-8000-${subjectType.length.toString().padStart(12, '0')}`,
    code: 'same-as-id',
    name,
    openReports: 1,
    reasons: { wrong_info: 0, not_genuine: 0, abusive: 1 },
    notes: ['Rude words'],
    firstReportedAt: '2026-12-15T10:00:00.000Z',
    content: `Text of the ${subjectType}`,
    ...extra,
  });
  const QUEUES = {
    requirement: [reported('requirement', 'Requirement in Hubballi')],
    response: [reported('response', 'Response to a requirement')],
    lead: [reported('lead', 'Lead on 2 BHK', { writtenBy: { name: 'Ravi', phone: '+919845012345' } })],
  };
  const setUp = () => {
    vi.spyOn(projects, 'fetchReportedPages').mockResolvedValue([]);
    vi.spyOn(reports, 'fetchReportedSubjects').mockImplementation(async (kind) =>
      kind === 'requirement' || kind === 'response' || kind === 'lead' ? QUEUES[kind] : [],
    );
    return {
      resolve: vi.spyOn(reports, 'resolveSubjectReports').mockResolvedValue({ reportsClosed: 1 }),
      pages: vi.spyOn(projects, 'resolvePageReports'),
    };
  };
  const rowOf = async (name: string) => (await screen.findByText(name)).closest('li') as HTMLElement;

  test('shows the reported text apart from the notes, with no public link, and only a lead names its writer', async () => {
    setUp();
    render(<ReportedPagesQueue />);

    const lead = await rowOf('Lead on 2 BHK');
    expect(within(lead).getByText('Text of the lead')).toBeInTheDocument();
    expect(within(lead).getByText('Reporters’ notes')).toBeInTheDocument();
    expect(within(lead).getByText(/Written by Ravi · \+91 98450 12345/)).toHaveTextContent('block this account in Users');
    expect(within(lead).queryByRole('button', { name: 'Take down' })).not.toBeInTheDocument();
    for (const name of ['Requirement in Hubballi', 'Response to a requirement']) {
      const row = await rowOf(name);
      expect(within(row).queryByRole('link')).not.toBeInTheDocument();
      expect(within(row).queryByText(/Written by/)).not.toBeInTheDocument();
      expect(within(row).getByRole('button', { name: 'Take down' })).toBeInTheDocument();
    }
  });

  test('each kind is resolved on its own path, never the project one', async () => {
    const { resolve, pages } = setUp();
    const user = userEvent.setup();
    render(<ReportedPagesQueue />);

    await user.click(within(await rowOf('Requirement in Hubballi')).getByRole('button', { name: 'Take down' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Reason the buyer will see'), 'Abusive wording in the post');
    await user.click(within(dialog).getByRole('button', { name: 'Take down' }));
    await user.click(within(await rowOf('Response to a requirement')).getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveFocus());
    await user.click(within(await rowOf('Lead on 2 BHK')).getByRole('button', { name: 'Mark actioned' }));

    expect(resolve.mock.calls).toEqual([
      ['requirement', { subjectId: QUEUES.requirement[0]!.subjectId, decision: 'take_down', reason: 'Abusive wording in the post' }],
      ['response', { subjectId: QUEUES.response[0]!.subjectId, decision: 'dismiss' }],
      ['lead', { subjectId: QUEUES.lead[0]!.subjectId, decision: 'actioned' }],
    ]);
    expect(pages).not.toHaveBeenCalled();
  });
});
