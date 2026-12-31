import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import ExpertsPage from '../routes/ExpertsPage';
import ServicesPage from '../routes/ServicesPage';
import { ServicesDialog } from '../components/ReferenceServices';

afterEach(() => vi.unstubAllGlobals());
function Location() {
  return <output aria-label="Current URL">{useLocation().search}</output>;
}
it('uses Sheet1 expert options and sends their search terms to the expert directory', async () => {
  const fetcher = vi.fn(async (_url: string) => ({
    ok: true,
    json: async () => ({ items: [], total: 0 }),
  }));
  vi.stubGlobal('fetch', fetcher);
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/services/experts?view=results']}>
      <ExpertsPage />
      <Location />
    </MemoryRouter>,
  );
  expect(await screen.findByText(/No expert advisors listed in .+ yet\./)).toBeInTheDocument();
  expect(screen.queryByText('Plan with the right expertise.')).not.toBeInTheDocument();
  expect(screen.queryByRole('combobox', { name: 'Expert type' })).not.toBeInTheDocument();
  // jsdom's 1024px window is tablet width, where the filters sit behind this button.
  await user.click(screen.getByRole('button', { name: 'Filters' }));
  await user.click(screen.getByText('Build and repair', { selector: 'summary' }));
  await user.click(screen.getByText('Expert consultants', { selector: 'summary' }));
  await user.click(screen.getByRole('checkbox', { name: 'Civil engineers' }));
  await user.click(screen.getByRole('checkbox', { name: 'Tax consultants' }));
  expect(screen.getByRole('checkbox', { name: 'Civil engineers' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Tax consultants' })).toBeChecked();
  expect(screen.getByLabelText('Current URL').textContent).toContain('serviceFilter=');
  await waitFor(() =>
    expect(
      fetcher.mock.calls.some(([url]) =>
        new URL(url, 'http://localhost').searchParams
          .get('type')
          ?.includes('Civil Engineer,TAX CONSULTANTS'),
      ),
    ).toBe(true),
  );
  expect(screen.queryByRole('button', { name: 'Grid view' })).not.toBeInTheDocument();
  expect(screen.queryByRole('checkbox', { name: 'Residential' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: 'All expert consultants' }));
  expect(screen.getByRole('checkbox', { name: 'All expert consultants' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Civil engineers' })).not.toBeChecked();
});
it('keeps provider niches independent and restores selected Sheet1 filters from the URL', async () => {
  const fetcher = vi.fn(async (_url: string) => ({
    ok: true,
    json: async () => ({ items: [], total: 0 }),
  }));
  vi.stubGlobal('fetch', fetcher);
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/services?serviceFilter=construction_workers%3A6']}>
      <ServicesPage />
    </MemoryRouter>,
  );
  await screen.findByText('No providers match these filters.');
  await user.click(screen.getByRole('button', { name: 'Filters' }));
  const workers = screen.getByText('Construction workers', { selector: 'summary' }).parentElement!;
  expect(within(workers).getByRole('checkbox', { name: 'Plumber' })).toBeChecked();
  await user.click(screen.getByText('Home repairs', { selector: 'summary' }));
  const repairs = screen.getByText('Home repairs', { selector: 'summary' }).parentElement!;
  expect(within(repairs).getByRole('checkbox', { name: 'Plumber' })).not.toBeChecked();
  await user.click(within(repairs).getByRole('checkbox', { name: 'All home repairs' }));
  expect(within(workers).getByRole('checkbox', { name: 'Plumber' })).toBeChecked();
  await waitFor(() =>
    expect(
      fetcher.mock.calls.some(([url]) => {
        const categories = new URL(url, 'http://localhost').searchParams
          .get('category')
          ?.split(',');
        return categories?.includes('plumbers') && categories.includes('solar');
      }),
    ).toBe(true),
  );
});
it('has no fee filter for experts, since the platform only connects people', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => ({ items: [], total: 0 }) })),
  );
  render(
    <MemoryRouter initialEntries={['/services/experts?view=results']}>
      <ExpertsPage />
    </MemoryRouter>,
  );
  expect(await screen.findByText(/No expert advisors listed in .+ yet\./)).toBeInTheDocument();
  expect(screen.queryByLabelText('Minimum fee (₹)')).not.toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'Price: low to high' })).not.toBeInTheDocument();
});
it('keeps the connect dialog open when a nested authentication dialog is cancelled', () => {
  const onClose = vi.fn();
  render(
    <ServicesDialog title="Connect" onClose={onClose}>
      <dialog open aria-label="Authenticate" onCancel={() => undefined}>
        Sign in
      </dialog>
    </ServicesDialog>,
  );
  screen
    .getByRole('dialog', { name: 'Authenticate' })
    .dispatchEvent(new Event('cancel', { bubbles: false }));
  expect(onClose).not.toHaveBeenCalled();
});

it('puts the focus back on the button that opened a services dialog', async () => {
  function Opener() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Open
        </button>
        {open ? (
          <ServicesDialog title="Connect" onClose={() => setOpen(false)}>
            <p>Body</p>
          </ServicesDialog>
        ) : null}
      </>
    );
  }
  const user = userEvent.setup();
  render(<Opener />);
  await user.click(screen.getByRole('button', { name: 'Open' }));
  await user.click(screen.getByRole('button', { name: 'Close dialog' }));
  expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
});
