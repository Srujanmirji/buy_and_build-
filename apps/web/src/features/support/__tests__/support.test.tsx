import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../shared/api/support.api');

import { openSupportTicket } from '../../../shared/api/support.api';
import { SupportPage } from '../routes/SupportPage';

function fillAndSubmit() {
  fireEvent.change(screen.getByPlaceholderText('Enter your full name'), {
    target: { value: 'Rajesh Kumar' },
  });
  fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
    target: { value: 'rajesh@example.in' },
  });
  fireEvent.change(screen.getByPlaceholderText(/Describe your issue/i), {
    target: { value: 'My order was charged twice and only one bag arrived.' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Submit/i }));
}

describe('SupportPage', () => {
  it('sends the message and shows the reference the server gave', async () => {
    // It used to invent "#TICKET-483920" after a 600ms wait and throw the
    // message away, so the number was proof of nothing.
    vi.mocked(openSupportTicket).mockResolvedValue({
      ticketCode: 'BNB-HELP-2026-309881',
      status: 'open',
      createdAt: '2026-08-22T10:39:12.053Z',
    });

    render(
      <MemoryRouter>
        <SupportPage />
      </MemoryRouter>,
    );
    fillAndSubmit();

    await waitFor(() =>
      expect(vi.mocked(openSupportTicket)).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'rajesh@example.in' }),
      ),
    );
    expect(await screen.findByText(/BNB-HELP-2026-309881/)).toBeInTheDocument();
    expect(screen.queryByText(/#TICKET-/)).not.toBeInTheDocument();
  });

  it('keeps what they wrote when sending fails, and says so', async () => {
    // Clearing the form and claiming success is exactly the old behaviour.
    vi.mocked(openSupportTicket).mockImplementation(() =>
      Promise.reject(new Error('Could not send your message. Please try again.')),
    );

    render(
      <MemoryRouter>
        <SupportPage />
      </MemoryRouter>,
    );
    fillAndSubmit();

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not send'));
    expect(screen.getByPlaceholderText(/Describe your issue/i)).toHaveValue(
      'My order was charged twice and only one bag arrived.',
    );
  });
});
