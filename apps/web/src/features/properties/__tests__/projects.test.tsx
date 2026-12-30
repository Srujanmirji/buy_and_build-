import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { ProjectCard } from '../components/ProjectCard';
import { bhkSummary, possessionLabel, priceRange } from '../project-display';

const CARD = {
  projectCode: 'PRJ-2026-123456',
  name: 'Sky Gardens',
  constructionStatus: 'under_construction' as const,
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  coverImageUrl: null,
  pricePaiseFrom: 45_00_000_00,
  pricePaiseTo: 1_20_00_000_00,
  bedrooms: [2, 3],
  possessionDate: '2027-12-01',
  builderName: 'Prestige Group',
  builderSlug: 'prestige-group',
  isReraVerified: false,
};

describe('project display', () => {
  it('reads a price range, a single "from" price, or says it is on request', () => {
    expect(priceRange(45_00_000_00, 1_20_00_000_00)).toBe('₹45 L – ₹1.2 Cr');
    expect(priceRange(45_00_000_00, null)).toBe('From ₹45 L');
    expect(priceRange(null, null)).toBe('Price on request');
  });

  it('sums up the BHK mix, studios and four-plus included', () => {
    expect(bhkSummary([0, 2, 3, 5])).toBe('1 RK, 2, 3, 4+ BHK');
    expect(bhkSummary([])).toBe('');
  });

  it('gives possession as month and year, without shifting time zones', () => {
    expect(possessionLabel('2027-12-01')).toBe('Possession Dec 2027');
    expect(possessionLabel(null)).toBeNull();
  });
});

describe('ProjectCard', () => {
  it('shows the project with its builder, place and price, and links to both pages', () => {
    render(
      <MemoryRouter>
        <ProjectCard project={CARD} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Sky Gardens' })).toHaveAttribute('href', '/properties/projects/PRJ-2026-123456');
    expect(screen.getByRole('link', { name: 'Prestige Group' })).toHaveAttribute('href', '/properties/builders/prestige-group');
    expect(screen.getByText('₹45 L – ₹1.2 Cr')).toBeInTheDocument();
    expect(screen.getByText('2, 3 BHK · Possession Dec 2027')).toBeInTheDocument();
  });

  it('shows the RERA badge only when our team verified it', () => {
    const { rerender } = render(
      <MemoryRouter>
        <ProjectCard project={CARD} />
      </MemoryRouter>,
    );
    expect(screen.queryByText('RERA verified')).not.toBeInTheDocument();
    rerender(
      <MemoryRouter>
        <ProjectCard project={{ ...CARD, isReraVerified: true }} />
      </MemoryRouter>,
    );
    expect(screen.getByText('RERA verified')).toBeInTheDocument();
  });

  it('asks for a card-sized copy of the cover photo', () => {
    const url = '/v1/listings/photos/00000000-0000-4000-8000-000000000001';
    const { container } = render(
      <MemoryRouter>
        <ProjectCard project={{ ...CARD, coverImageUrl: url }} />
      </MemoryRouter>,
    );
    expect(container.querySelector('img')).toHaveAttribute('src', `${url}?w=480`);
  });
});

describe('floor plans', () => {
  it('hold their room on the page before the picture arrives', () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../properties.css'), 'utf8');
    const rule = css.match(/\.project-plans img \{[^}]*\}/)?.[0];
    expect(rule).toContain('aspect-ratio: 4 / 3;');
    expect(rule).toContain('object-fit: contain;');
  });
});

// jsdom lays nothing out, so this holds the rule that keeps the page to the screen's width.
describe('the unit prices table', () => {
  it('scrolls inside its own column instead of widening the page', () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../properties.css'), 'utf8');
    const rule = css.match(/\.project-detail-layout \{[^}]*\}/)?.[0];
    expect(rule).toContain('grid-template-columns: minmax(0, 1fr);');
  });
});
