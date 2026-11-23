import { render, screen } from '@testing-library/react';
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
      <MemoryRouter initialEntries={['/services/experts?view=results']}>
        <ExpertsPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/No expert advisors listed in .+ yet\./)).toBeInTheDocument();
    expect(screen.getByText('EXPERT CONSULTANTS', { selector: 'summary' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Join as an expert advisor' })).toHaveAttribute(
      'href',
      '/services/become-an-expert',
    );
  });
  it('shows retryable discovery errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('Network unavailable');
      }),
    );
    render(
      <MemoryRouter initialEntries={['/services/experts?view=results']}>
        <ExpertsPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Network unavailable');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
  it('starts provider onboarding through the existing account sign-in flow', async () => {
    const request = vi.fn(async () => ({
      ok: true,
      json: async () => ({ categories: [], services: [] }),
    }));
    vi.stubGlobal('fetch', request);
    render(
      <MemoryRouter>
        <ProviderEnquiryPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('link', { name: 'Sign in to continue' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit enquiry' })).not.toBeInTheDocument();
  });
});
