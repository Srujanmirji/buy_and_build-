import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import userEvent from '@testing-library/user-event';
import { expertFilters, providerFilters } from '@buybuild/contracts/trade-catalogue';
import { displayLabel, savedName, tradeName, urlSlug } from '@buybuild/contracts/trade-labels';
import { directorySections, findGroup, groupHref } from '../catalogue-navigation';
import { DirectoryFilters } from '../components/DirectoryFilters';
import { ResultsTrail } from '../components/ResultsTrail';
import { loader as groupLoader, ServiceGroupPage } from '../routes/ServiceGroupPage';
import ExpertsPage from '../routes/ExpertsPage';

afterEach(() => vi.unstubAllGlobals());

describe('catalogue labels', () => {
  it('fixes the sheet’s spelling and reads naturally, without changing filter ids', () => {
    expect(displayLabel('WIRING & ELECRTICIAN')).toBe('Wiring & electrician');
    expect(displayLabel('DOMESTIIC HELP')).toBe('Domestic help');
    expect(displayLabel('HOUSE KEEPING / CLEANING  MULTI OPTIONAL')).toBe(
      'Housekeeping / cleaning',
    );
    expect(displayLabel('AC TECHNICIAN')).toBe('AC technician');
    expect(displayLabel('B2B')).toBe('For offices and shops');
    expect(displayLabel('PACKING AND UN PACKING')).toBe('Packing and unpacking');
    expect(displayLabel('SECURITY, CCTV SALES AND SERVICES')).toBe(
      'Security, CCTV sales and services',
    );
  });

  it('keeps each group’s address when its name is corrected', () => {
    expect(urlSlug('HOUSE KEEPING / CLEANING  MULTI OPTIONAL')).toBe('house-keeping-cleaning');
    expect(urlSlug('LIGHTINGS')).toBe('lightings');
    expect(urlSlug('CONSTRUCTION EQUIPMENTS')).toBe('construction-equipment');
  });

  it('names a stored category, and corrects saved text only when it is a catalogue name', () => {
    expect(tradeName('owen_repair_technician')).toBe('Oven repair technician');
    expect(tradeName('beuty_makeover')).toBe('Beauty makeover');
    expect(tradeName('pest_control_b2b')).toBe('Pest control for businesses');
    expect(tradeName('tutoring')).toBe('Tutoring');
    expect(savedName('Wiring & Elecrtician in Vidyagiri')).toBe('Wiring & electrician in Vidyagiri');
    expect(savedName('Owen repair technician')).toBe('Oven repair technician');
    expect(savedName('Inverter / UPS repair')).toBe('Inverter / UPS repair');
    expect(savedName('Owen Fernandes, painter')).toBe('Owen Fernandes, painter');
  });

  it.each([
    { expert: false, filters: providerFilters },
    { expert: true, filters: expertFilters },
  ])('shows no filter in the sheet’s capitals or spelling (experts: $expert)', ({ expert, filters }) => {
    render(
      <MemoryRouter>
        <DirectoryFilters expert={expert} open onClose={() => undefined} showClear={false} />
      </MemoryRouter>,
    );
    const panel = screen.getByRole('group', { name: expert ? 'Expert type' : 'Service category' });
    const shown = [...panel.querySelectorAll('label, summary')].map((item) => item.textContent ?? '');
    const boxes = panel.querySelectorAll('input[type="checkbox"]');
    expect(boxes).toHaveLength(
      filters.flatMap(({ niches }) => niches.flatMap(({ options }) => options)).length,
    );
    expect(
      shown.filter(
        (name) =>
          /[A-Z]{5}/.test(name) ||
          /all option|b2b|multi optional|domestiic|beuty|\bowen|technitian|elecrt|equipments/i.test(name),
      ),
    ).toEqual([]);
  });

  it('opens a group page only when there is something to choose', () => {
    const workers = findGroup('build-and-repair', 'construction-workers')!;
    expect(groupHref(workers)).toBe('/services/build-and-repair/construction-workers');

    const packers = directorySections
      .flatMap((section) => section.groups)
      .find((group) => group.heading === 'Packers and movers')!;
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
    expect(document.querySelector('.svc-hero-panel img')).toHaveAttribute(
      'src',
      '/trade_contractor_banner.jpg',
    );
    expect(screen.getByRole('link', { name: 'Civil engineers' })).toHaveAttribute(
      'href',
      '/services/experts?serviceFilter=expert_consultants%3A2',
    );
    const featured = screen.getByRole('list', { name: 'Featured expert types' });
    expect(within(featured).getAllByRole('link')).toHaveLength(3);
    const more = screen.getByRole('list', { name: 'More expert types' });
    expect(within(more).getAllByRole('link')).toHaveLength(6);
    expect(screen.queryByRole('link', { name: 'Tax consultants' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View all 17 expert types' }));
    expect(within(more).getAllByRole('link')).toHaveLength(14);
    expect(screen.getByRole('link', { name: 'Tax consultants' })).toHaveAttribute(
      'href',
      '/services/experts?serviceFilter=expert_consultants%3A17',
    );
    await user.click(screen.getByRole('button', { name: 'Show fewer expert types' }));
    expect(within(more).getAllByRole('link')).toHaveLength(6);
    expect(fetcher).not.toHaveBeenCalled();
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
    expect(trail).toHaveTextContent('Services›Build and repair›Construction workers›Mason');
    expect(
      screen.getAllByRole('listitem').find((chip) => chip.getAttribute('aria-current')),
    ).toHaveTextContent('Mason');
  });
});

describe('a service list’s address on the server', () => {
  const load = (section: string, group: string) => groupLoader({ params: { section, group } } as never);

  it('answers 404 for a list that does not exist, and 200 for one that does', () => {
    expect(load('foo', 'bar')).toMatchObject({ init: { status: 404 } });
    expect(load('build-and-repair', 'construction-workers')).toBeNull();
  });
});
