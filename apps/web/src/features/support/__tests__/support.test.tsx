import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../shared/api/support.api');
const { fetchMyOrders } = vi.hoisted(() => ({ fetchMyOrders: vi.fn() }));
vi.mock('../../../shared/api/orders.api', () => ({ fetchMyOrders }));

import { isSupportTopic } from '@buybuild/contracts/support-topics';
import { openSupportTicket } from '../../../shared/api/support.api';
import { resetOrderingCache } from '../../../shared/api/ordering.api';
import { clearSession } from '../../../shared/stores/session.store';
import { signInAsBuyer } from '../../../test/sessionTestUtils';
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

  it('offers only topics the help desk files as chosen, and sends the one picked', async () => {
    render(
      <MemoryRouter>
        <SupportPage />
      </MemoryRouter>,
    );
    const topic = screen.getByLabelText('Topic / Category');
    const offered = within(topic).getAllByRole<HTMLOptionElement>('option');
    expect(offered.filter((option) => !isSupportTopic(option.value)).map((option) => option.value)).toEqual([]);

    fireEvent.change(topic, { target: { value: offered.find((option) => /Verification/.test(option.text))?.value } });
    fillAndSubmit();

    await waitFor(() =>
      expect(vi.mocked(openSupportTicket)).toHaveBeenCalledWith(expect.objectContaining({ category: 'Seller Help' })),
    );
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

  it('shows each problem beside its field and sends nothing', () => {
    vi.mocked(openSupportTicket).mockClear();
    render(
      <MemoryRouter>
        <SupportPage />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }));

    const name = screen.getByLabelText(/Full Name/);
    expect(name).toHaveAccessibleDescription('Tell us your name.');
    expect(name).toHaveFocus();
    expect(screen.getByLabelText(/Message Description/)).toHaveAccessibleDescription(
      'Tell us a little more about what went wrong.',
    );
    expect(screen.getAllByRole('alert')).toHaveLength(3);
    expect(openSupportTicket).not.toHaveBeenCalled();
  });

  it('starts a product enquiry on the materials topic, at the form the link names', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/support?about=UltraTech%20Super%20Cement#ticket']}>
        <SupportPage />
      </MemoryRouter>,
    );

    expect(screen.getByLabelText('Topic / Category')).toHaveValue('Materials & Sellers');
    expect(screen.getByLabelText(/Message Description/)).toHaveValue(
      'I would like a quote for: UltraTech Super Cement',
    );
    expect(container.querySelector('#ticket')).toContainElement(screen.getByLabelText(/Full Name/));
  });

  it('starts a request to add a product a seller could not find', () => {
    render(
      <MemoryRouter initialEntries={['/support?sell=Ramco%20PPC#ticket']}>
        <SupportPage />
      </MemoryRouter>,
    );

    expect(screen.getByLabelText('Topic / Category')).toHaveValue('Materials & Sellers');
    expect(screen.getByLabelText<HTMLTextAreaElement>(/Message Description/).value).toContain('please add it: Ramco PPC');
  });

  it('leaves the scroll position to the router, which goes to the form', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    render(
      <MemoryRouter>
        <SupportPage />
      </MemoryRouter>,
    );

    expect(scrollTo).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Topic / Category')).toHaveValue('General Query');
  });
});

describe('the refunds article while ordering is closed', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearSession();
    resetOrderingCache();
    fetchMyOrders.mockReset();
  });

  const renderClosed = () => {
    resetOrderingCache();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ isOpen: false })));
    render(
      <MemoryRouter>
        <SupportPage />
      </MemoryRouter>,
    );
  };
  const article = () => screen.queryByRole('heading', { name: /refunds/i });

  it('is there for a buyer who has an order', async () => {
    signInAsBuyer();
    fetchMyOrders.mockResolvedValue([{ orderCode: 'BNB-A' }]);
    renderClosed();

    expect(await screen.findByRole('heading', { name: /refunds/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Payments & Pricing' })).toBeInTheDocument();
    // The article says to use the form, so the form offers the topic too.
    expect(screen.getByRole('option', { name: /billing/i })).toBeInTheDocument();
  });

  it('is not there for a buyer who never ordered, and a visitor is not asked', async () => {
    signInAsBuyer();
    fetchMyOrders.mockResolvedValue([]);
    renderClosed();
    await waitFor(() => expect(fetchMyOrders).toHaveBeenCalled());
    expect(article()).not.toBeInTheDocument();

    clearSession();
    fetchMyOrders.mockClear();
    renderClosed();
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(fetchMyOrders).not.toHaveBeenCalled();
  });
});
