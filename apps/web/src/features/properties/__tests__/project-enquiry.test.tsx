import { render as renderDom, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import * as reveals from '../../../shared/api/reveals.api';
import { clearSession, setSession } from '../../../shared/stores/session.store';
import { ProjectEnquiryForm } from '../components/ProjectEnquiryForm';

const PROJECTS = [
  { projectCode: 'PRJ-1', name: 'Sky Gardens' },
  { projectCode: 'PRJ-2', name: 'Lake View' },
];
/** The sign-in dialog links to the sign-in page, so it needs a router. */
const render = (ui: ReactElement) => renderDom(<MemoryRouter>{ui}</MemoryRouter>);

const MESSAGE = 'Is a 3 BHK on a high floor still available?';

describe('ProjectEnquiryForm', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearSession();
  });

  test('says the buyer’s details go to the builder before anything is sent', () => {
    render(<ProjectEnquiryForm builderName="Acme Homes" projects={PROJECTS.slice(0, 1)} />);

    expect(screen.getByText(/shares your name and phone number with Acme Homes/)).toBeInTheDocument();
    // One project: nothing to pick.
    expect(screen.queryByLabelText('Project')).not.toBeInTheDocument();
  });

  test('a signed-in buyer picks a project, sends, and is told the builder will call', async () => {
    const user = userEvent.setup();
    setSession({ id: 'u1', name: 'Ravi', isOnboarded: true } as never, 'buyer');
    const send = vi
      .spyOn(reveals, 'sendEnquiry')
      .mockResolvedValue({ subjectType: 'project', subjectCode: 'PRJ-2', name: 'Lake View' });
    render(<ProjectEnquiryForm builderName="Acme Homes" projects={PROJECTS} />);

    await user.selectOptions(screen.getByLabelText('Project'), 'PRJ-2');
    await user.type(screen.getByLabelText('Your question'), `  ${MESSAGE}  `);
    await user.click(screen.getByRole('button', { name: 'Send enquiry' }));

    expect(send).toHaveBeenCalledWith('PRJ-2', MESSAGE);
    expect(await screen.findByRole('status')).toHaveTextContent('Acme Homes has your message about Lake View');
  });

  test('a message that is too short is caught before sending', async () => {
    const user = userEvent.setup();
    setSession({ id: 'u1', name: 'Ravi', isOnboarded: true } as never, 'buyer');
    const send = vi.spyOn(reveals, 'sendEnquiry');
    render(<ProjectEnquiryForm builderName="Acme Homes" projects={PROJECTS.slice(0, 1)} />);

    await user.type(screen.getByLabelText('Your question'), 'hi');
    await user.click(screen.getByRole('button', { name: 'Send enquiry' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Write at least 10 characters.');
    expect(send).not.toHaveBeenCalled();

    // Editing the message clears the error.
    await user.type(screen.getByLabelText('Your question'), ' there');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('the server’s reason is shown when it refuses, and the message is kept', async () => {
    const user = userEvent.setup();
    setSession({ id: 'u1', name: 'Ravi', isOnboarded: true } as never, 'buyer');
    vi.spyOn(reveals, 'sendEnquiry').mockRejectedValue(
      new Error('You have already sent an enquiry about this project.'),
    );
    render(<ProjectEnquiryForm builderName="Acme Homes" projects={PROJECTS.slice(0, 1)} />);

    await user.type(screen.getByLabelText('Your question'), MESSAGE);
    await user.click(screen.getByRole('button', { name: 'Send enquiry' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('already sent an enquiry');
    expect(screen.getByLabelText('Your question')).toHaveValue(MESSAGE);
  });

  test('a signed-out buyer is asked to sign in, and nothing is sent yet', async () => {
    const user = userEvent.setup();
    const send = vi.spyOn(reveals, 'sendEnquiry');
    render(<ProjectEnquiryForm builderName="Acme Homes" projects={PROJECTS.slice(0, 1)} />);

    await user.type(screen.getByLabelText('Your question'), MESSAGE);
    await user.click(screen.getByRole('button', { name: 'Sign in and send' }));

    expect(send).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Your question')).toHaveValue(MESSAGE);
  });

  test('renders nothing for a builder with no live projects', () => {
    render(<ProjectEnquiryForm builderName="Acme Homes" projects={[]} />);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });
});
