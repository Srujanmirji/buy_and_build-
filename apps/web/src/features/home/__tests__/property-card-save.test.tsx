import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { PropertyDiscoveryCard } from '../components/PropertyDiscoveryCard';
import { resetShortlistForTests } from '../../../shared/stores/shortlist.store';

afterEach(() => {
  resetShortlistForTests();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('the heart on a home page property card', () => {
  test('saves to the account, so it asks a signed-out visitor to sign in', async () => {
    render(
      <MemoryRouter>
        <PropertyDiscoveryCard
          item={{
            id: 'PROP-1',
            title: '2 BHK in Vidyanagar',
            locality: 'Vidyanagar',
            city: 'Hubballi',
            pricePaise: 15_000_00,
            bedrooms: 2,
            areaSqft: null,
            propertyType: 'Rent',
            isVerified: false,
            badge: 'For rent',
            href: '/properties/PROP-1',
          }}
        />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Save 2 BHK in Vidyanagar' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(localStorage.getItem('buybuild_saved_properties_v1')).toBeNull();
  });
});
