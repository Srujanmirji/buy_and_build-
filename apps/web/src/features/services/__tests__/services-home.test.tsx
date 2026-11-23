import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { directorySections, displayLabel, findGroup, groupHref } from '../catalogue-navigation';
import { ServicesHome } from '../components/ServicesHome';
import { ResultsTrail } from '../components/ResultsTrail';
import { ServiceGroupPage } from '../routes/ServiceGroupPage';

afterEach(() => vi.unstubAllGlobals());

describe('catalogue labels', () => {
  it('fixes the sheet’s spelling and reads naturally, without changing filter ids', () => {
    expect(displayLabel('WIRING & ELECRTICIAN')).toBe('Wiring & Electrician');
    expect(displayLabel('DOMESTIIC HELP')).toBe('Domestic Help');
    expect(displayLabel('HOUSE KEEPING / CLEANING  MULTI OPTIONAL')).toBe(
      'House Keeping / Cleaning',
    );
    expect(displayLabel('AC TECHNICIAN')).toBe('AC Technician');
    expect(displayLabel('B2B')).toBe('For offices and shops');
  });

  it('opens a group page only when there is something to choose', () => {
    const workers = findGroup('build-and-repair', 'construction-workers')!;
    expect(groupHref(workers)).toBe('/services/build-and-repair/construction-workers');

    const packers = directorySections
      .flatMap((section) => section.groups)
      .find((group) => group.heading === 'Packers and Movers')!;
    expect(groupHref(packers)).toMatch(/^\/services\?serviceFilter=/);
  });
});

describe('Services home', () => {
  it('shows every section as tiles and no results', () => {
    render(
      <MemoryRouter>
        <ServicesHome />
      </MemoryRouter>,
    );

    for (const heading of ['Build and Repair', 'Home Hygiene', 'Events', 'Travel']) {
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    }
    const build = screen.getByRole('heading', { name: 'Build and Repair' }).closest('section')!;
    expect(within(build).getByRole('link', { name: /Construction Workers/ })).toHaveAttribute(
      'href',
      '/services/build-and-repair/construction-workers',
    );
    expect(document.getElementById('service-results')).toBeNull();
  });
});

describe('Group page', () => {
  it('lists the services in the group, "All" first, with counts above zero only', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify([{ category: 'masonry', total: 3 }]))),
    );

    render(
      <MemoryRouter initialEntries={['/services/build-and-repair/construction-workers']}>
        <Routes>
          <Route path="/services/:section/:group" element={<ServiceGroupPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const links = screen.getAllByRole('link', { name: /All construction workers|Mason|Painter/ });
    expect(links[0]).toHaveTextContent('All construction workers');
    const mason = screen.getByRole('link', { name: /^Mason/ });
    expect(mason).toHaveAttribute('href', '/services?serviceFilter=construction_workers%3A2');
    expect(await within(mason).findByText('3 providers')).toBeInTheDocument();
    expect(
      within(screen.getByRole('link', { name: /^Painter/ })).queryByText(/provider/),
    ).toBeNull();
  });
});

describe('Results trail', () => {
  it('shows where the results came from and the other services in the group', () => {
    render(
      <MemoryRouter initialEntries={['/services?serviceFilter=construction_workers:2']}>
        <ResultsTrail />
      </MemoryRouter>,
    );

    const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(trail).toHaveTextContent('Services›Build and Repair›Construction Workers›Mason');
    expect(
      screen.getAllByRole('listitem').find((chip) => chip.getAttribute('aria-current')),
    ).toHaveTextContent('Mason');
  });
});
