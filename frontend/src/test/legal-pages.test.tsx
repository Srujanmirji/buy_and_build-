import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { router } from '../routes/router';

function renderAt(path: string) {
  const memoryRouter = createMemoryRouter(router.routes, { initialEntries: [path] });
  return render(<RouterProvider router={memoryRouter} />);
}

describe('Legal, About & Contact pages', () => {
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

  it('renders the About page with links into all three marketplaces', async () => {
    renderAt('/about');

    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Browse properties/ })).toHaveAttribute(
      'href',
      '/properties',
    );
    expect(screen.getByRole('link', { name: /Order materials/ })).toHaveAttribute(
      'href',
      '/materials',
    );
    expect(screen.getByRole('link', { name: /Find professionals/ })).toHaveAttribute(
      'href',
      '/services',
    );
  });

  it('validates the contact form before accepting a submission', async () => {
    const user = userEvent.setup();
    renderAt('/contact');

    const submit = await screen.findByRole('button', { name: 'Send message' });
    await user.click(submit);

    expect(screen.getByText('Please enter your name')).toBeInTheDocument();
    expect(screen.getByText('Please enter an email address or mobile number')).toBeInTheDocument();
    expect(
      screen.getByText('Please describe your issue in at least 20 characters'),
    ).toBeInTheDocument();
  });

  it('rejects a malformed contact detail', async () => {
    const user = userEvent.setup();
    renderAt('/contact');

    await user.type(await screen.findByLabelText(/Your name/), 'Ravi Kumar');
    await user.type(screen.getByLabelText(/Email or mobile number/), 'not-a-contact');
    await user.type(
      screen.getByLabelText(/Message/),
      'My cement delivery has not arrived at the site yet.',
    );
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    expect(
      screen.getByText('Enter a valid email address or 10-digit Indian mobile number'),
    ).toBeInTheDocument();
  });

  it('confirms a valid contact submission with a quotable reference', async () => {
    const user = userEvent.setup();
    renderAt('/contact');

    await user.type(await screen.findByLabelText(/Your name/), 'Ravi Kumar');
    await user.type(screen.getByLabelText(/Email or mobile number/), 'ravi@example.com');
    await user.type(
      screen.getByLabelText(/Message/),
      'My cement delivery has not arrived at the site yet.',
    );
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    const status = await screen.findByRole('status', {}, { timeout: 3000 });
    expect(status).toHaveTextContent(/BNB-SUP-\d{4}-\d{6}/);
  });

  it('warns users never to send credentials through the contact form', async () => {
    renderAt('/contact');

    expect(
      await screen.findByText(/do not include your full Aadhaar number, PAN, passwords, or OTPs/),
    ).toBeInTheDocument();
  });

  it('reaches every legal and company page from the footer on any route', () => {
    renderAt('/');

    const legalNav = screen.getByRole('navigation', { name: 'Legal and company' });
    const expected: [string, string][] = [
      ['About Us', '/about'],
      ['Contact', '/contact'],
      ['Support', '/support'],
      ['Privacy Policy', '/privacy'],
      ['Terms of Service', '/terms'],
    ];

    for (const [name, href] of expected) {
      expect(within(legalNav).getByRole('link', { name })).toHaveAttribute('href', href);
    }
  });

  it('never points the footer privacy link at the account page', () => {
    renderAt('/');

    const legalNav = screen.getByRole('navigation', { name: 'Legal and company' });
    expect(within(legalNav).getByRole('link', { name: 'Privacy Policy' })).not.toHaveAttribute(
      'href',
      '/account',
    );
  });
});
