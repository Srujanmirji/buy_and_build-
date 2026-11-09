import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { it, expect, vi } from 'vitest';
import AdminServicesPage from '../routes/AdminServicesPage';
import { workspace } from '../services.api';
vi.mock('../services.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services.api')>()),
  workspace: vi.fn().mockResolvedValue({ requests: [], jobs: [], offerings: [] }),
  serviceCall: vi.fn(async (path: string) =>
    path === '/admin/catalogue' ? { categories: [], services: [] } : [],
  ),
}));
it('keeps the admin route in operations mode with private provider enquiry controls', async () => {
  render(
    <MemoryRouter>
      <AdminServicesPage />
    </MemoryRouter>,
  );
  expect(await screen.findByRole('heading', { name: 'Service operations' })).toBeInTheDocument();
  expect(
    await screen.findByRole('heading', { name: 'Service provider enquiries' }),
  ).toBeInTheDocument();
  expect(workspace).toHaveBeenCalledWith(true);
  expect(
    screen.queryByRole('heading', { name: 'My service requests & jobs' }),
  ).not.toBeInTheDocument();
});
