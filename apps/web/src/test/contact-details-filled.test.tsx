import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { appRoutes } from './appRouter';

/**
 * Once the client's details are filled in, one edit to contact-details.ts
 * reaches every page Cashfree's reviewers read.
 */
vi.mock('../shared/api/support.api');
vi.mock('../shared/lib/contact-details', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../shared/lib/contact-details')>()),
  REGISTERED_ADDRESS: '12 Station Road, Hubballi, Karnataka 580020',
  GRIEVANCE_OFFICER: 'Asha Rao',
}));

function renderAt(path: string) {
  return render(
    <RouterProvider router={createMemoryRouter(appRoutes, { initialEntries: [path] })} />,
  );
}

describe('the client’s contact details, once filled in', () => {
  it('name the grievance officer on the privacy policy', async () => {
    renderAt('/privacy');

    expect(await screen.findByText('Name: Asha Rao')).toBeInTheDocument();
    expect(screen.queryByText(/GRIEVANCE OFFICER NAME/)).not.toBeInTheDocument();
  });

  it('show the registered address on the contact page', async () => {
    renderAt('/contact');

    expect(
      await screen.findByText('12 Station Road, Hubballi, Karnataka 580020'),
    ).toBeInTheDocument();
  });
});
