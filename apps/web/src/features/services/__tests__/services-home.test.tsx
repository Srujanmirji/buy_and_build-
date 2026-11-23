import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import userEvent from '@testing-library/user-event';
import { directorySections, displayLabel, findGroup, groupHref } from '../catalogue-navigation';
import { ServicesHome } from '../components/ServicesHome';
import { ResultsTrail } from '../components/ResultsTrail';
import { ServiceGroupPage } from '../routes/ServiceGroupPage';
import ExpertsPage from '../routes/ExpertsPage';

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
  it('browses expert types with three featured cards and six more, then expands in place', async () => {
    const user = userEvent.setup();
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    render(
      <MemoryRouter initialEntries={['/services/experts']}>
        <ExpertsPage />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole('heading', { name: 'Find trusted expert advisors' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Civil Engineers' })).toHaveAttribute(
      'href',
      '/services/experts?serviceFilter=expert_consultants%3A2',
    );
    const featured = screen.getByRole('list', { name: 'Featured expert types' });
    expect(within(featured).getAllByRole('link')).toHaveLength(3);
    const more = screen.getByRole('list', { name: 'More expert types' });
    expect(within(more).getAllByRole('link')).toHaveLength(6);
    expect(screen.queryByRole('link', { name: 'Tax Consultants' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View all 17 expert types' }));
    expect(within(more).getAllByRole('link')).toHaveLength(14);
    expect(screen.getByRole('link', { name: 'Tax Consultants' })).toHaveAttribute(
      'href',
      '/services/experts?serviceFilter=expert_consultants%3A17',
    );
    await user.click(screen.getByRole('button', { name: 'Show fewer expert types' }));
    expect(within(more).getAllByRole('link')).toHaveLength(6);
    expect(fetcher).not.toHaveBeenCalled();
  });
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
    expect(within(build).getByRole('button', { name: 'Construction Workers' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(document.getElementById('service-results')).toBeNull();
  });

  it('expands categories and sub-services in place while preserving results links', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ServicesHome />
      </MemoryRouter>,
    );
    const build = within(
      screen.getByRole('heading', { name: 'Build and Repair' }).closest('section')!,
    );
    expect(build.queryByRole('button', { name: 'Expert Consultants' })).not.toBeInTheDocument();
    expect(build.getByRole('link', { name: 'Mason' })).toHaveAttribute(
      'href',
      '/services?serviceFilter=construction_workers%3A2',
    );
    expect(build.queryByRole('link', { name: 'Welder' })).not.toBeInTheDocument();
    await user.click(build.getByRole('button', { name: 'View all 5 categories' }));
    expect(build.getByRole('button', { name: 'Expert Consultants' })).toBeVisible();
    await user.click(build.getByRole('button', { name: 'View all 17 services' }));
    expect(build.getByRole('link', { name: 'Site Cleaner' })).toBeVisible();
    await user.click(build.getByRole('button', { name: 'Expert Consultants' }));
    expect(build.getByRole('link', { name: 'Civil Engineers' })).toHaveAttribute(
      'href',
      '/services/experts?serviceFilter=expert_consultants%3A2',
    );
    expect(build.queryByRole('link', { name: 'Site Cleaner' })).not.toBeInTheDocument();
    expect(build.queryByRole('link', { name: 'Geotechnical Engineer' })).not.toBeInTheDocument();
  });

  it('keeps short sections complete and single-choice categories directly navigable', () => {
    render(
      <MemoryRouter>
        <ServicesHome />
      </MemoryRouter>,
    );
    const travel = within(screen.getByRole('heading', { name: 'Travel' }).closest('section')!);
    expect(travel.getAllByRole('link')).toHaveLength(2);
    expect(travel.queryByRole('button')).not.toBeInTheDocument();
    const events = within(screen.getByRole('heading', { name: 'Events' }).closest('section')!);
    expect(events.getByRole('link', { name: 'Lightings' })).toBeVisible();
    expect(events.queryByRole('link', { name: 'Event Organisers' })).not.toBeInTheDocument();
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
