import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { ServiceCataloguePanel } from '../components/ServiceCataloguePanel';
import { OFFLINE_MESSAGE } from '../../../shared/api/api-origin';
afterEach(() => vi.unstubAllGlobals());
describe('service flows', () => {
  it('offers real service niches without inventing providers or a fixed price', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          categories: [{ slug: 'cleaning', name: 'Cleaning', group: 'Home', isActive: true }],
          services: [
            {
              id: 'clean_bathroom',
              category: 'cleaning',
              name: 'Bathroom cleaning',
              mode: 'package',
              niche: 'visit',
              description: 'Choose the units to clean.',
              isActive: true,
            },
          ],
        }),
      })),
    );
    render(
      <MemoryRouter>
        <ServiceCataloguePanel />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('link', { name: /Bathroom cleaning/ })).toHaveAttribute(
      'href',
      '/services/request?service=clean_bathroom',
    );
    expect(screen.getByText(/Prices and availability come from providers/)).toBeInTheDocument();
  });
  it('shows an honest retryable failure when the catalogue cannot load', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('Network unavailable');
      }),
    );
    render(
      <MemoryRouter>
        <ServiceCataloguePanel />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(OFFLINE_MESSAGE);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
