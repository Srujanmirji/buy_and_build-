import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { Header } from '../app/layouts/Header';
import { MobileHeader } from '../app/layouts/MobileHeader';

vi.mock('../shared/api/premium.api', () => ({ usePremium: () => null }));
vi.mock('../shared/stores/session.store', () => ({ useSession: () => null }));
vi.mock('../shared/components/LocationPickerModal', () => ({ LocationPickerModal: () => null }));
vi.mock('../app/layouts/PropertiesMegaMenu', () => ({ PropertiesMegaMenu: () => null }));
vi.mock('../app/layouts/ServicesMegaMenu', () => ({ ServicesMegaMenu: () => null }));

it('opens the unified listing menu immediately after Services in the desktop header', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>,
  );
  const nav = screen.getByRole('navigation', { name: 'Main Navigation' });
  const details = nav.querySelector('details')!;
  expect(
    within(nav).getByRole('link', { name: 'Services' }).closest('.marketplace-properties-nav')
      ?.nextElementSibling,
  ).toBe(details);
  await user.click(within(nav).getByText('List my business or service'));
  expect(details).toHaveAttribute('open');
  expect(within(details).getByRole('link', { name: 'List a business or service' })).toHaveAttribute(
    'href',
    '/services/become-a-provider',
  );
  expect(within(details).getByRole('link', { name: 'Become a silver seller' })).toHaveAttribute(
    'href',
    '/seller',
  );
  await user.click(within(details).getByRole('link', { name: 'Become a silver seller' }));
  expect(details).not.toHaveAttribute('open');
});

it('groups listing, seller and agent links in the mobile menu', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <MobileHeader />
    </MemoryRouter>,
  );
  await user.click(screen.getByRole('button', { name: 'Open menu' }));
  const nav = screen.getByRole('navigation', { name: 'Mobile main navigation' });
  await user.click(within(nav).getByText('List my business or service'));
  const listing = within(nav).getByRole('navigation', { name: 'List my business or service' });
  expect(
    within(listing)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href')),
  ).toEqual(['/services/become-a-provider', '/seller', '/agent/login']);
});
