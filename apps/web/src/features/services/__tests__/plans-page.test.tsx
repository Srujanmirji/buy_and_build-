import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { PlansPage } from '../routes/PlansPage';
import { ListedSuccess } from '../components/ListedSuccess';
import { ServicesMegaMenu } from '../../../app/layouts/ServicesMegaMenu';

// An admin-set membership price, so the page has a number it could show.
// BnB Assured still cannot be bought, so the page must not quote it.
vi.mock('../../../shared/api/premium.api', () => ({
  usePremium: () => ({ isEnabled: true, pricePaise: 49_900 }),
}));

const provider = {
  id: '11111111-1111-4111-8111-111111111111',
  listingCode: 'SRV-NEW',
  businessName: 'Deshpande Plumbing Works',
  category: 'plumbers',
  city: 'Dharwad',
  locality: 'Saptapur',
  pincode: '580021',
  about: '',
  experienceYears: 5,
  projectsCompleted: 20,
  ratingCount: 0,
  isVerified: false,
};

describe('The plans page, while BnB Assured cannot be bought', () => {
  function mount() {
    return render(
      <MemoryRouter>
        <PlansPage />
      </MemoryRouter>,
    );
  }

  it('says BnB Assured is coming soon and lists what it will include', () => {
    mount();

    const assured = screen.getByRole('region', { name: 'BnB Assured' });
    expect(within(assured).getByText(/coming soon/i)).toBeInTheDocument();
    expect(
      within(assured).getByRole('heading', { name: 'What it will include' }),
    ).toBeInTheDocument();
    expect(within(assured).getByText('See who is interested in you')).toBeInTheDocument();
  });

  it('quotes no price, offers no billing period and has nothing to press', () => {
    const { container } = mount();

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /billing/i })).not.toBeInTheDocument();
    expect(container).not.toHaveTextContent(/₹[1-9]|\/ month|\/ year/);
    expect(container).not.toHaveTextContent(
      /Most calls|months free|cancel anytime|UPI or card|Get BnB Assured/i,
    );
  });

  it('still lists a business for free', () => {
    mount();

    expect(screen.getByRole('link', { name: 'List my business free' })).toHaveAttribute(
      'href',
      '/services/list-your-business',
    );
  });
});

describe('What a newly listed business is told to do next', () => {
  it('offers no verification it cannot do and sells no plan', () => {
    const { container } = render(
      <MemoryRouter>
        <ListedSuccess provider={provider as never} />
      </MemoryRouter>,
    );

    // Verification is an admin's review; nothing on the plans page does it.
    expect(container).not.toHaveTextContent(/Get verified|ID check/i);
    expect(screen.queryByRole('link', { name: /Verify|See plans/ })).not.toBeInTheDocument();
    expect(container).not.toHaveTextContent(/Become BnB Assured|3 quick steps/i);
    expect(container).toHaveTextContent(/BnB Assured.*coming soon/i);
    expect(screen.getByRole('link', { name: /What BnB Assured will include/ })).toHaveAttribute(
      'href',
      '/services/plans',
    );
    expect(screen.getByRole('link', { name: /Add photos/ })).toHaveAttribute(
      'href',
      '/services/workspace',
    );
  });
});

describe('The services menu for businesses', () => {
  it('says BnB Assured is coming and leads to what it will include', () => {
    render(
      <MemoryRouter>
        <ServicesMegaMenu selectedCity="Dharwad" isOpen onClose={() => {}} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /For Business/ }));

    expect(screen.queryByRole('link', { name: 'Get BnB Assured' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /BnB Assured.*coming soon/i })).toHaveAttribute(
      'href',
      '/services/plans',
    );
  });
});
