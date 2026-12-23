import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { appRoutes } from './appRouter';
import { openSupportTicket } from '../shared/api/support.api';

vi.mock('../shared/api/support.api');

afterEach(() => vi.mocked(openSupportTicket).mockReset());

async function fillContactForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText(/Your name/), 'Ravi Kumar');
  await user.type(screen.getByLabelText(/Email/), 'ravi@example.com');
  await user.type(
    screen.getByLabelText(/Message/),
    'My cement delivery has not arrived at the site yet.',
  );
}

function renderAt(path: string) {
  const memoryRouter = createMemoryRouter(appRoutes, { initialEntries: [path] });
  return render(<RouterProvider router={memoryRouter} />);
}

describe('Legal, About & Contact pages', () => {
  it('makes no made-up claims on the help page and gives a support address that receives mail', async () => {
    const user = userEvent.setup();
    renderAt('/support');

    const page = await screen.findByTestId('support-page');
    expect(page).not.toHaveTextContent(/Average Resolution|Material Desk/);
    for (const button of within(page).getAllByRole('button', { name: /Read Full Guide/ })) {
      await user.click(button);
      expect(page).not.toHaveTextContent(/Average Resolution|Material Desk/);
    }
    expect(page).toHaveTextContent('support@buynbuild.in');
  });

  it('renders the Privacy Policy with its identity-document commitments', async () => {
    renderAt('/privacy');

    expect(
      await screen.findByRole('heading', { name: 'Privacy Policy', level: 1 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /How We Handle Aadhaar, PAN, and KYC Documents/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Grievance Officer/ })).toBeInTheDocument();
  });

  it('exposes an on-page navigation with anchors matching every privacy section', async () => {
    renderAt('/privacy');

    const nav = await screen.findByRole('navigation', { name: 'On this page' });
    const links = within(nav).getAllByRole('link');
    expect(links.length).toBeGreaterThan(5);

    for (const link of links) {
      const href = link.getAttribute('href') ?? '';
      expect(href.startsWith('#')).toBe(true);
      expect(document.getElementById(href.slice(1))).not.toBeNull();
    }
  });

  it('renders the Terms of Service including the intermediary disclaimer', async () => {
    renderAt('/terms');

    expect(
      await screen.findByRole('heading', { name: 'Terms of Service', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Our Role/ })).toBeInTheDocument();
    expect(screen.getByText(/Buy N Build is an intermediary/)).toBeInTheDocument();
  });

  it('promises nothing about materials that the marketplace does not do', async () => {
    renderAt('/about');
    expect(await screen.findByText(/TMT steel/)).toBeInTheDocument();
    expect(screen.queryByText(/verified dealers|GST invoicing/i)).toBeNull();
    expect(screen.queryByText(/slot you choose|delivered to your site/i)).toBeNull();
  });

  it('renders the About page with links into all three marketplaces', async () => {
    renderAt('/about');

    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Browse properties/ })).toHaveAttribute(
      'href',
      '/properties',
    );
    expect(within(screen.getByRole('main')).getByRole('link', { name: /Browse materials/ })).toHaveAttribute(
      'href',
      '/materials',
    );
    expect(screen.getByRole('link', { name: /Find professionals/ })).toHaveAttribute(
      'href',
      '/services',
    );
  });

  it('shows no address on the contact page while it is still a placeholder', async () => {
    renderAt('/contact');

    expect(await screen.findByRole('button', { name: 'Send message' })).toBeInTheDocument();
    expect(screen.queryByText(/REGISTERED ADDRESS/)).not.toBeInTheDocument();
  });

  it('validates the contact form before sending anything', async () => {
    const user = userEvent.setup();
    renderAt('/contact');

    const submit = await screen.findByRole('button', { name: 'Send message' });
    await user.click(submit);

    expect(screen.getByText('Please enter your name')).toBeInTheDocument();
    expect(screen.getByText('Enter an email address we can reply to')).toBeInTheDocument();
    expect(
      screen.getByText('Please describe your issue in at least 20 characters'),
    ).toBeInTheDocument();
    expect(openSupportTicket).not.toHaveBeenCalled();
  });

  it('rejects a malformed mobile number', async () => {
    const user = userEvent.setup();
    renderAt('/contact');

    await fillContactForm(user);
    await user.type(screen.getByLabelText(/Mobile number/), '12345');
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    expect(
      screen.getByText('Enter a 10-digit Indian mobile number, or leave it empty'),
    ).toBeInTheDocument();
    expect(openSupportTicket).not.toHaveBeenCalled();
  });

  it('sends the message and shows the reference the server gave', async () => {
    // The reference used to be invented in the browser and the message dropped.
    vi.mocked(openSupportTicket).mockResolvedValue({
      ticketCode: 'BNB-HELP-2026-309881',
      status: 'open',
      createdAt: '2026-12-10T10:39:12.053Z',
    });
    const user = userEvent.setup();
    renderAt('/contact');

    await fillContactForm(user);
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('BNB-HELP-2026-309881');
    expect(openSupportTicket).toHaveBeenCalledWith({
      name: 'Ravi Kumar',
      email: 'ravi@example.com',
      phone: '',
      category: 'Materials & Sellers',
      priority: 'standard',
      message: 'My cement delivery has not arrived at the site yet.',
    });
  });

  it('keeps the message and says so when it could not be sent', async () => {
    vi.mocked(openSupportTicket).mockRejectedValue(new Error('Could not send your message.'));
    const user = userEvent.setup();
    renderAt('/contact');

    await fillContactForm(user);
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not send your message.');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Message/)).toHaveValue(
      'My cement delivery has not arrived at the site yet.',
    );
  });

  it('warns users never to send credentials through the contact form', async () => {
    renderAt('/contact');

    expect(
      await screen.findByText(/do not include your full Aadhaar number, PAN, passwords, or OTPs/),
    ).toBeInTheDocument();
  });

  it('reaches every legal and company page from the footer on any route', async () => {
    renderAt('/');
    // The home route has a loader, so the first render is a tick away.
    await screen.findByRole('main');

    const footer = screen.getByRole('contentinfo');
    const expected: [string, string][] = [
      ['About', '/about'],
      ['Contact', '/contact'],
      ['Help and support', '/support'],
      ['Privacy', '/privacy'],
      ['Terms', '/terms'],
    ];

    for (const [name, href] of expected) {
      expect(within(footer).getByRole('link', { name })).toHaveAttribute('href', href);
    }
  });

  it('never points the footer privacy link at the account page', async () => {
    renderAt('/');
    // The home route has a loader, so the first render is a tick away.
    await screen.findByRole('main');

    const legalNav = screen.getByRole('navigation', { name: 'Legal' });
    expect(within(legalNav).getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
  });
});
