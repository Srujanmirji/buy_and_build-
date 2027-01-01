import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { Footer } from '../app/layouts/Footer';
import { FOOTER_COLUMNS } from '../app/layouts/footer-links';

/**
 * One honest footer: every link it shows goes to a route that exists, and it
 * makes no promise the business cannot keep.
 */
function renderFooter() {
  return render(
    <MemoryRouter>
      <Footer />
    </MemoryRouter>,
  );
}

describe('Footer', () => {
  it('shows every link that needs no switch, pointing where it says', () => {
    renderFooter();
    const footer = screen.getByRole('contentinfo');

    for (const column of FOOTER_COLUMNS) {
      for (const link of column.links.filter((entry) => !entry.isPremium && !entry.isOrdering)) {
        expect(within(footer).getByRole('link', { name: link.label })).toHaveAttribute('href', link.to);
      }
    }
  });

  it('links only to routes the site has', () => {
    const known = /^\/(properties|seller|materials|checkout|services|about|contact|support|account|premium)(\/|\?|$)/;

    for (const column of FOOTER_COLUMNS) {
      for (const link of column.links) {
        expect(link.to).toMatch(known);
      }
    }
  });

  it('promises no phone line, response time or certification it cannot back', () => {
    renderFooter();
    const text = screen.getByRole('contentinfo').textContent ?? '';

    expect(text).not.toMatch(/24\/7|toll-free|SLA|NABL|1800/i);
  });

  it('keeps privacy, terms and cookie settings reachable', () => {
    renderFooter();
    const legal = screen.getByRole('navigation', { name: 'Legal' });

    expect(within(legal).getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
    expect(within(legal).getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
    expect(within(legal).getByRole('button', { name: 'Cookie settings' })).toBeInTheDocument();
  });
});
