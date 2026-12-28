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
  SUPPORT_PHONE: '+91 90000 00001',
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

  it('give the phone number on the privacy policy, beside the grievance officer', async () => {
    renderAt('/privacy');

    expect(await screen.findByText('Phone: +91 90000 00001')).toBeInTheDocument();
  });

  it.each(['/contact', '/support'])('let a visitor call the phone number from %s', async (path) => {
    renderAt(path);

    expect(await screen.findByRole('link', { name: '+91 90000 00001' })).toHaveAttribute(
      'href',
      'tel:+919000000001',
    );
  });

  it('are written the way the site writes every phone number', async () => {
    const real = await vi.importActual<typeof import('../shared/lib/contact-details')>(
      '../shared/lib/contact-details',
    );

    expect(real.SUPPORT_PHONE).toMatch(/^\+91 \d{5} \d{5}$/);
  });
});
