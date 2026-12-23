import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { UnavailableListingNotice } from '../components/UnavailableListingNotice';

describe('the unavailable listing page', () => {
  it('says the property is gone, names it, and points back to search', () => {
    render(
      <MemoryRouter>
        <UnavailableListingNotice
          listing={{
            listingCode: 'PROP-2026-000009',
            title: 'Paused flat',
            city: 'Hubballi',
            localityPublic: 'Vidyanagar',
            propertyType: 'apartment',
            reason: 'paused',
          }}
          similar={[]}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'This property is no longer available' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Paused flat in Vidyanagar, Hubballi');
    expect(screen.getByRole('link', { name: 'Back to search' }).getAttribute('href')).toBe('/properties');
  });

  it('says an expired listing is no longer listed, not that it is paused', () => {
    render(
      <MemoryRouter>
        <UnavailableListingNotice
          listing={{
            listingCode: 'PROP-2026-000010',
            title: 'Expired flat',
            city: 'Hubballi',
            localityPublic: 'Vidyanagar',
            propertyType: 'apartment',
            reason: 'expired',
          }}
          similar={[]}
        />
      </MemoryRouter>,
    );

    const status = screen.getByRole('status').textContent ?? '';
    expect(status).toContain('Expired flat in Vidyanagar, Hubballi is no longer listed');
    expect(status).not.toContain('paused');
  });

  it.each(['paused', 'expired'] as const)('names the city once when the locality carries it (%s)', (reason) => {
    render(
      <MemoryRouter>
        <UnavailableListingNotice
          listing={{
            listingCode: 'PROP-2026-000011',
            title: 'Corner flat',
            city: 'Dharwad',
            localityPublic: 'Dharwad Vidyagiri',
            propertyType: 'apartment',
            reason,
          }}
          similar={[]}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('status').textContent).toContain('Corner flat in Dharwad Vidyagiri is ');
  });
});
