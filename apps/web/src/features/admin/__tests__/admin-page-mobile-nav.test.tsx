import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { AdminPage } from '../routes/AdminPage';
import { fetchAdminOverview } from '../admin.api';

// Every call the console makes stays pending, so the tabs render their loading
// state and nothing else; the overview is answered below.
vi.mock('../admin.api', async (importOriginal) => {
  const real = await importOriginal<Record<string, unknown>>();
  return Object.fromEntries(
    Object.keys(real).map((name) => [name, vi.fn(() => new Promise(() => {}))]),
  );
});

function Where() {
  const location = useLocation();
  return <output data-testid="where">{location.search}</output>;
}

function renderAdmin(search = '') {
  return render(
    <MemoryRouter initialEntries={[`/admin${search}`]}>
      <AdminPage />
      <Where />
    </MemoryRouter>,
  );
}

const overview = {
  userCount: 0,
  publishedListings: 0,
  awaitingReview: 3,
  providerCount: 0,
  orderCount: 0,
  revenuePaise: 0,
  agentCount: 0,
  outstandingCommissionPoints: 0,
  pendingKycCount: 0,
};

describe('Admin console navigation on a phone', () => {
  beforeEach(() => {
    vi.mocked(fetchAdminOverview).mockResolvedValue(overview);
  });

  test('offers every tab the sidebar offers, in the same order', () => {
    renderAdmin();

    const sidebar = within(screen.getByRole('navigation', { name: 'Admin Navigation' }));
    const sidebarLabels = sidebar
      .getAllByRole('button')
      .map((button) => button.querySelector('span')?.textContent);
    const options = within(screen.getByLabelText('Admin section')).getAllByRole('option');

    expect(sidebarLabels.length).toBeGreaterThan(10);
    expect(options.map((option) => option.textContent?.replace(/ \(\d+\)$/, ''))).toEqual(
      sidebarLabels,
    );
  });

  test('carries the sidebar’s counts, and no count where nothing waits', async () => {
    renderAdmin();

    expect(await screen.findByRole('option', { name: 'Listings (3)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'KYC' })).toBeInTheDocument();
  });

  test('picking a tab opens it, and the select shows where the admin is', async () => {
    const user = userEvent.setup();
    renderAdmin('?tab=deliveries&offset=40');

    const select = screen.getByLabelText('Admin section');
    expect(select).toHaveValue('deliveries');

    await user.selectOptions(select, 'premium');

    await waitFor(() => expect(select).toHaveValue('premium'));
    // The page the admin was on belongs to the tab being left.
    expect(screen.getByTestId('where')).toHaveTextContent('?tab=premium');
    expect(screen.getByTestId('where')).not.toHaveTextContent('offset');
  });

  test('a tab opens on its own first view, not on the filters it was left with', async () => {
    const user = userEvent.setup();
    renderAdmin(
      '?tab=support&tickets=closed&role=blocked&action=user.&sellers=trading&product-category=cement' +
        '&product-status=retired&product-needs=gst&product-page=3&sort-category=cement&sort-page=2',
    );

    await user.selectOptions(screen.getByLabelText('Admin section'), 'premium');

    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\?tab=premium$/));
  });
});
