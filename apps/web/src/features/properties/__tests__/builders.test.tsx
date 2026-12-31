import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { BuilderCard, builderInitials, citySummary } from '../components/BuilderCard';
import { builderFiltersFrom } from '../routes/BuildersPage';

const BUILDER = {
  id: '11111111-1111-4111-8111-111111111111',
  slug: 'acme-homes',
  name: 'Acme Homes',
  description: '',
  logoUrl: null,
  establishedYear: 2004,
  website: null,
  isVerified: false,
  projectCount: 3,
  cities: ['Belagavi', 'Dharwad', 'Hubballi', 'Mysuru', 'Pune'],
};

describe('builder display', () => {
  it('makes a two-letter mark from the name, ignoring punctuation', () => {
    expect(builderInitials('Prestige Group & Sons')).toBe('PG');
    expect(builderInitials('sobha')).toBe('S');
  });

  it('lists up to three cities and counts the rest', () => {
    expect(citySummary(['Hubballi'])).toBe('Hubballi');
    expect(citySummary(BUILDER.cities)).toBe('Belagavi, Dharwad, Hubballi +2 more');
  });
});

describe('BuilderCard', () => {
  it('links to the builder page and shows live projects, year and cities', () => {
    render(
      <MemoryRouter>
        <BuilderCard builder={BUILDER} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Acme Homes' })).toHaveAttribute('href', '/properties/builders/acme-homes');
    expect(screen.getByText('3 live projects')).toBeInTheDocument();
    expect(screen.getByText('Since 2004')).toBeInTheDocument();
    expect(screen.getByText('Belagavi, Dharwad, Hubballi +2 more')).toBeInTheDocument();
  });

  it('says the papers were checked only when our team has seen them, and never calls a builder verified', () => {
    const { rerender } = render(
      <MemoryRouter>
        <BuilderCard builder={BUILDER} />
      </MemoryRouter>,
    );
    expect(screen.queryByText('Registration papers checked')).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <BuilderCard builder={{ ...BUILDER, isVerified: true, projectCount: 1 }} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Registration papers checked')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/verified/i);
    expect(screen.getByText('1 live project')).toBeInTheDocument();
  });
});

describe('builder directory filters', () => {
  it('reads the URL the server loader is given, dropping blanks and bad pages', () => {
    expect(builderFiltersFrom(new URLSearchParams('q=+acme+&city=&verified=true&page=3'))).toEqual({
      q: 'acme',
      city: undefined,
      verified: 'true',
      limit: 24,
      offset: 48,
    });
    expect(builderFiltersFrom(new URLSearchParams('verified=yes&page=-2'))).toEqual({
      q: undefined,
      city: undefined,
      verified: undefined,
      limit: 24,
      offset: 0,
    });
  });
});
