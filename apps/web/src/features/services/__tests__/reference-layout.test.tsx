import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import ExpertsPage from '../routes/ExpertsPage';
import { ServicesDialog } from '../components/ReferenceServices';

afterEach(() => vi.unstubAllGlobals());
function Location() {
  return <output aria-label="Current URL">{useLocation().search}</output>;
}
it('replaces the custom hero and type dropdown with expandable checkbox filters that combine selections', async () => {
  const fetcher = vi.fn(async () => ({ ok: true, json: async () => ({ items: [], total: 0 }) }));
  vi.stubGlobal('fetch', fetcher);
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ExpertsPage />
      <Location />
    </MemoryRouter>,
  );
  expect(await screen.findByText(/No expert advisors listed in .+ yet\./)).toBeInTheDocument();
  expect(screen.queryByText('Plan with the right expertise.')).not.toBeInTheDocument();
  expect(screen.queryByRole('combobox', { name: 'Expert type' })).not.toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: 'Civil Engineer' })).toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: 'Civil Engineer' }));
  await user.click(screen.getByRole('checkbox', { name: 'Residential' }));
  await user.click(screen.getByRole('checkbox', { name: 'Commercial' }));
  expect(screen.getByRole('checkbox', { name: 'Residential' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Commercial' })).toBeChecked();
  await waitFor(() =>
    expect(
      decodeURIComponent(screen.getByLabelText('Current URL').textContent ?? '').replaceAll(
        '+',
        ' ',
      ),
    ).toContain('specialization=Residential,Commercial'),
  );
  expect(screen.queryByRole('button', { name: 'Grid view' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'More expert types' }));
  expect(screen.getByRole('checkbox', { name: 'Electrical Engineer' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'More specializations' }));
  expect(screen.getByRole('checkbox', { name: 'Vastu' })).toBeInTheDocument();
});
it('has no fee filter for experts, since the platform only connects people', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => ({ items: [], total: 0 }) })),
  );
  render(
    <MemoryRouter>
      <ExpertsPage />
    </MemoryRouter>,
  );
  expect(await screen.findByText('No experts match these filters.')).toBeInTheDocument();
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
