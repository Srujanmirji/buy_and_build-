import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import * as profileApi from '../profile.api';
import * as shortlist from '../../../shared/api/shortlist.api';
import { ProfileForm } from '../components/ProfileForm';
import { SavedListings } from '../components/SavedListings';

afterEach(() => vi.restoreAllMocks());

/** While a section loads it holds the room its content will take. */
describe('account loading states', () => {
  test('saved properties show rows, and say what is loading', () => {
    vi.spyOn(shortlist, 'fetchShortlist').mockReturnValue(new Promise(() => {}));
    const { container } = render(
      <MemoryRouter>
        <SavedListings />
      </MemoryRouter>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading your saved properties…');
    expect(container.querySelectorAll('.animate-pulse')).toHaveLength(3);
  });

  test('the profile shows the shape of its form', () => {
    vi.spyOn(profileApi, 'fetchProfile').mockReturnValue(new Promise(() => {}));
    const { container } = render(
      <MemoryRouter>
        <ProfileForm />
      </MemoryRouter>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading your details…');
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(8);
  });
});
