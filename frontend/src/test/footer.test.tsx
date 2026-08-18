import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { Footer } from '../app/Footer';
import { FOOTER_COLUMNS } from '../app/footerLinks';

/**
 * The footer was 892 lines of hand-written links. These pin the behaviour that
 * refactor had to preserve: every route still gets its own columns, and the
 * homepage keeps the brand block that is not a column and went missing on the
 * first attempt.
 */
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="*" element={<Footer />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Footer', () => {
  it.each([
    ['/support', '/support'],
    ['/properties', '/properties'],
    ['/materials', '/materials'],
    ['/services', '/services'],
    ['/seller', '/seller'],
  ])('renders every link for %s', (path, key) => {
    renderAt(path);
    const footer = screen.getByRole('contentinfo');

    for (const column of FOOTER_COLUMNS[key]) {
      for (const link of column.links) {
        const label = link.label.replace('{city}', 'Dharwad');
        expect(within(footer).getAllByText(label).length).toBeGreaterThan(0);
      }
    }
  });

  it('shares the support columns with /help', () => {
    renderAt('/help');

    expect(screen.getByText('Support Categories')).toBeInTheDocument();
  });

  it('keeps the contact and compliance columns, which are not links', () => {
    // These stayed as markup; the refactor must not have dropped them.
    renderAt('/support');

    // The number also appears in the help-desk banner above, hence getAllByText.
    expect(screen.getAllByText(/Toll-Free: \+91 1800 123 4567/).length).toBeGreaterThan(0);
    expect(screen.getByText(/NABL/)).toBeInTheDocument();
  });

  it('keeps the brand block on the homepage footer', () => {
    // Not a column, so the first pass at this refactor lost it.
    renderAt('/');

    expect(screen.getByText(/premier 3-in-1 marketplace/i)).toBeInTheDocument();
  });

  it('follows the selected location in link labels', () => {
    localStorage.setItem(
      'buybuild_location_v2',
      JSON.stringify({ pincode: '590001', district: 'Belagavi', state: 'Karnataka' }),
    );
    renderAt('/properties');

    expect(screen.getByText(/Top Localities in Belagavi/i)).toBeInTheDocument();
    expect(screen.queryByText(/\{city\}/)).not.toBeInTheDocument();
    localStorage.clear();
  });
});
