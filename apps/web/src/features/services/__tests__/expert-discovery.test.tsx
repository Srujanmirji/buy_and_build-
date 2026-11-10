import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, it, expect, vi } from 'vitest';
import ExpertsPage from '../routes/ExpertsPage';
import ProviderEnquiryPage from '../routes/ProviderEnquiryPage';
afterEach(() => vi.unstubAllGlobals());
describe('expert and service-provider discovery', () => {
  it('shows real empty results and URL-backed expert filters without fake prices', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ items: [], total: 0 }) })),
    );
    render(
      <MemoryRouter>
        <ExpertsPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/No expert advisors listed in .+ yet\./)).toBeInTheDocument();
    // Expert filters are specializations; the onboarding links left the directory.
    expect(screen.getByRole('checkbox', { name: 'Residential' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Become an expert' })).not.toBeInTheDocument();
  });
  it('shows retryable discovery errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('Network unavailable');
      }),
    );
    render(
      <MemoryRouter>
        <ExpertsPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Network unavailable');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
  it('submits a provider enquiry separately from publishing a business', async () => {
    const request = vi.fn(async () => ({
      ok: true,
      json: async () => ({ id: '11111111-1111-4111-8111-111111111111' }),
    }));
    vi.stubGlobal('fetch', request);
    const u = userEvent.setup();
    render(
      <MemoryRouter>
        <ProviderEnquiryPage />
      </MemoryRouter>,
    );
    await u.type(screen.getByLabelText('Full name'), 'Test Professional');
    await u.type(screen.getByLabelText('Contact number'), '9800008001');
    await u.type(screen.getByLabelText('Email address'), 'professional@example.com');
    await u.click(screen.getByRole('button', { name: 'Submit enquiry' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Enquiry received');
    expect(request).toHaveBeenCalledWith(
      '/v1/services/provider-enquiries',
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
