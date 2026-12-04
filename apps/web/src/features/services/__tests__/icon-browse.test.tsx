import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';
import { ServicesHome } from '../components/ServicesHome';
import { directorySections, specificOptions } from '../catalogue-navigation';

it('stacks every section and opens independent category panels on demand', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ServicesHome />
    </MemoryRouter>,
  );
  expect(screen.queryByRole('group', { name: 'Browse sections' })).not.toBeInTheDocument();
  for (const heading of [
    'Build and Repair',
    'Home Hygiene',
    'Appliance and Electronics Repair',
    'Events',
    'Travel',
    'Other',
  ]) {
    expect(screen.getByRole('heading', { name: heading, level: 2 })).toBeVisible();
  }
  expect(document.querySelector('.svc-home img')).toBeNull();
  expect(document.querySelector('.svc-hero-panel img')).toHaveAttribute(
    'src',
    '/repairs_technician_banner.jpg',
  );
  const workers = screen.getByRole('button', { name: 'Construction Workers' });
  expect(workers).toHaveAttribute('aria-expanded', 'false');
  await user.click(workers);
  expect(document.getElementById(workers.getAttribute('aria-controls')!)).toHaveAttribute(
    'aria-labelledby',
    workers.id,
  );
  expect(screen.getByRole('link', { name: 'Mason' })).toHaveAttribute(
    'href',
    '/services?serviceFilter=construction_workers%3A2',
  );
  expect(screen.getByRole('link', { name: 'Site Cleaner' })).toBeVisible();
  const hygiene = within(
    screen.getByRole('heading', { name: 'Home Hygiene', level: 2 }).closest('section')!,
  );
  await user.click(hygiene.getByRole('button', { name: 'House Keeping / Cleaning' }));
  expect(hygiene.getByRole('link', { name: 'Bathroom / Toilet Cleaning' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Site Cleaner' })).toBeVisible();
  await user.click(hygiene.getByRole('button', { name: 'Collapse services' }));
  expect(hygiene.getByRole('button', { name: 'House Keeping / Cleaning' })).toHaveFocus();
  expect(
    hygiene.queryByRole('link', { name: 'Bathroom / Toilet Cleaning' }),
  ).not.toBeInTheDocument();
  const appliances = within(
    screen
      .getByRole('heading', { name: 'Appliance and Electronics Repair', level: 2 })
      .closest('section')!,
  );
  await user.click(appliances.getByRole('button', { name: 'Appliance and Electronics Repair' }));
  expect(appliances.getByRole('link', { name: 'AC Technician' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Rent and Hire' })).toHaveAttribute(
    'href',
    expect.stringContaining('serviceFilter='),
  );
  expect(screen.getByRole('link', { name: 'Event Organisers' })).toBeVisible();
});

it('shows every Home Repairs choice immediately, without a second expansion', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ServicesHome />
    </MemoryRouter>,
  );
  await user.click(screen.getByRole('button', { name: 'Home Repairs' }));
  const panel = within(screen.getByRole('region', { name: 'Home Repairs' }));
  const repairs = directorySections
    .flatMap((section) => section.groups)
    .find((group) => group.slug === 'home-repairs')!;
  for (const option of specificOptions(repairs)) {
    expect(panel.getByRole('link', { name: option.label })).toBeVisible();
  }
  expect(panel.getByRole('link', { name: 'Solar Technician' })).toBeVisible();
  expect(panel.queryByRole('button', { name: /View all/ })).not.toBeInTheDocument();
});
