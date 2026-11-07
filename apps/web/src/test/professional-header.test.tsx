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

it('opens both onboarding routes immediately after Services in the desktop header', async () => {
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
  await user.click(within(nav).getByText('Join as a professional'));
  expect(details).toHaveAttribute('open');
  expect(within(details).getByRole('link', { name: 'Become a service provider' })).toHaveAttribute(
    'href',
    '/services/become-a-provider',
  );
  expect(within(details).getByRole('link', { name: 'Become an expert advisor' })).toHaveAttribute(
    'href',
    '/services/become-an-expert',
  );
  await user.click(within(details).getByRole('link', { name: 'Become an expert advisor' }));
  expect(details).not.toHaveAttribute('open');
});

it('places both onboarding links after Services in the mobile menu', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <MobileHeader />
    </MemoryRouter>,
  );
  await user.click(screen.getByRole('button', { name: 'Open menu' }));
  const nav = screen.getByRole('navigation', { name: 'Mobile main navigation' });
  const links = within(nav).getAllByRole('link');
  const index = links.findIndex((link) => link.textContent === 'Services');
  expect(links[index + 1]).toHaveAttribute('href', '/services/become-a-provider');
  expect(links[index + 2]).toHaveAttribute('href', '/services/become-an-expert');
});
