import { describe, expect, test, vi, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { ReceivedReveals } from '../components/ReceivedReveals';
import { RevealContactCard } from '../../../shared/components/RevealContactCard';
import * as reveals from '../../../shared/api/reveals.api';

/**
 * The owner's half of a reveal: who asked, with a number to call back — and
 * the buyer told, before revealing, that this is what happens.
 */
function renderLeads(url = '/account/leads') {
  render(
    <MemoryRouter initialEntries={[url]}>
      <ReceivedReveals />
    </MemoryRouter>,
  );
}

describe('who asked for your number', () => {
  afterEach(() => vi.restoreAllMocks());

  test('shows an enquiry with its message, marked as one, linked to the project', async () => {
    vi.spyOn(reveals, 'fetchReceivedReveals').mockResolvedValue([
      {
        id: '3',
        subjectType: 'project',
        subjectCode: 'PRJ-2026-123456',
        subjectName: 'Sky Gardens',
        buyerName: 'Meera',
        buyerPhone: '+919845011111',
        revealedAt: '2026-11-25T10:00:00.000Z',
        kind: 'enquiry',
        message: 'Is a 3 BHK on a high floor still available?',
        status: 'new',
      },
    ]);
    renderLeads();

    expect(await screen.findByText('Is a 3 BHK on a high floor still available?')).toBeInTheDocument();
    expect(screen.getByText('Enquiry')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sky Gardens' })).toHaveAttribute(
      'href',
      '/properties/projects/PRJ-2026-123456',
    );
    expect(screen.getByRole('link', { name: '+91 98450 11111' })).toHaveAttribute('href', 'tel:+919845011111');
  });

  test('lists each buyer with a number to call and the listing they asked about', async () => {
    vi.spyOn(reveals, 'fetchReceivedReveals').mockResolvedValue([
      {
        id: '1',
        subjectType: 'listing',
        subjectCode: 'PROP-2026-000001',
        subjectName: '2 BHK near Vidyanagar',
        buyerName: 'Ravi',
        buyerPhone: '+919845012345',
        revealedAt: '2026-10-20T10:00:00.000Z',
        kind: 'reveal' as const,
        message: null,
        status: 'new',
      },
      {
        id: '2',
        subjectType: 'provider',
        subjectCode: 'SRV-2026-000002',
        subjectName: 'Sharma Plumbing',
        buyerName: null,
        buyerPhone: '+919845099999',
        revealedAt: '2026-10-19T10:00:00.000Z',
        kind: 'reveal' as const,
        message: null,
        status: 'called',
      },
    ]);
    renderLeads();

    expect(await screen.findByText('Ravi')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+91 98450 12345' })).toHaveAttribute(
      'href',
      'tel:+919845012345',
    );
    expect(screen.getByRole('link', { name: '2 BHK near Vidyanagar' })).toHaveAttribute(
      'href',
      '/properties/PROP-2026-000001',
    );
    expect(screen.getByText('A buyer')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sharma Plumbing' })).toHaveAttribute(
      'href',
      '/services/SRV-2026-000002',
    );
  });

  test('the owner marks a lead, and a failed save puts it back and says why', async () => {
    vi.spyOn(reveals, 'fetchReceivedReveals').mockResolvedValue([
      {
        id: '1',
        subjectType: 'listing',
        subjectCode: 'PROP-2026-000001',
        subjectName: 'Flat',
        buyerName: 'Ravi',
        buyerPhone: '+919845012345',
        revealedAt: '2026-10-20T10:00:00.000Z',
        kind: 'reveal' as const,
        message: null,
        status: 'new',
      },
    ]);
    const save = vi.spyOn(reveals, 'updateLead').mockResolvedValueOnce();
    renderLeads();

    const select = await screen.findByLabelText('Status');
    expect(select).toHaveValue('new');

    fireEvent.change(select, { target: { value: 'visit_planned' } });
    expect(save).toHaveBeenCalledWith('1', { status: 'visit_planned' });
    expect(select).toHaveValue('visit_planned');

    save.mockRejectedValueOnce(new Error('Could not save the status.'));
    fireEvent.change(select, { target: { value: 'closed' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save the status.');
    await waitFor(() => expect(select).toHaveValue('visit_planned'));
  });

  test('tabs show the leads in one status, and the URL can open on one', async () => {
    const lead = (id: string, buyerName: string, status: 'new' | 'called') => ({
      id,
      subjectType: 'listing' as const,
      subjectCode: 'PROP-1',
      subjectName: 'Flat',
      buyerName,
      buyerPhone: '+919845012345',
      revealedAt: '2026-10-20T10:00:00.000Z',
      kind: 'reveal' as const,
      message: null,
      status,
    });
    vi.spyOn(reveals, 'fetchReceivedReveals').mockResolvedValue([
      lead('1', 'Ravi', 'new'),
      lead('2', 'Asha', 'called'),
      lead('3', 'Meera', 'new'),
    ]);
    renderLeads('/account/leads?status=called');

    expect(await screen.findByText('Asha')).toBeInTheDocument();
    expect(screen.queryByText('Ravi')).not.toBeInTheDocument();

    const tabs = within(screen.getByRole('group', { name: 'Show leads that are' }));
    fireEvent.click(tabs.getByRole('button', { name: 'New · 2' }));

    expect(screen.getByText('Ravi')).toBeInTheDocument();
    expect(screen.getByText('Meera')).toBeInTheDocument();
    expect(screen.queryByText('Asha')).not.toBeInTheDocument();
  });

  test('the owner adds a note, and it shows on the lead once saved', async () => {
    const user = userEvent.setup();
    vi.spyOn(reveals, 'fetchReceivedReveals').mockResolvedValue([
      {
        id: '1',
        subjectType: 'listing',
        subjectCode: 'PROP-1',
        subjectName: 'Flat',
        buyerName: 'Ravi',
        buyerPhone: '+919845012345',
        revealedAt: '2026-10-20T10:00:00.000Z',
        kind: 'reveal' as const,
        message: null,
        status: 'new',
        note: null,
      },
    ]);
    const save = vi.spyOn(reveals, 'updateLead').mockResolvedValue();
    renderLeads();

    await user.click(await screen.findByRole('button', { name: 'Add note' }));
    await user.type(screen.getByLabelText(/Note/), 'Call after 6pm');
    await user.click(screen.getByRole('button', { name: 'Save note' }));

    expect(save).toHaveBeenCalledWith('1', { note: 'Call after 6pm' });
    // The box is gone by then, so the words below are the saved note's.
    expect(await screen.findByRole('button', { name: 'Edit note' })).toBeInTheDocument();
    expect(screen.getByText('Call after 6pm')).toBeInTheDocument();
  });

  test('nobody yet says what will appear, rather than nothing', async () => {
    vi.spyOn(reveals, 'fetchReceivedReveals').mockResolvedValue([]);
    renderLeads();

    expect(await screen.findByText(/Nobody yet/)).toBeInTheDocument();
  });

  test('a failed load says so', async () => {
    vi.spyOn(reveals, 'fetchReceivedReveals').mockRejectedValue(new Error('Server down'));
    renderLeads();

    expect(await screen.findByRole('alert')).toHaveTextContent('Server down');
  });
});

describe('the buyer is told before revealing', () => {
  test('the contact card says their name and number go to whoever posted it', () => {
    render(
      <MemoryRouter>
        <RevealContactCard
          subjectType="listing"
          subjectCode="PROP-2026-000001"
          redirectTo="/properties/PROP-2026-000001#contact"
          heading="Contact the seller"
          sharesWith="agent"
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText('Revealing shares your name and number with the agent, so they can call you back.'),
    ).toBeInTheDocument();
  });
});
