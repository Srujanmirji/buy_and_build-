import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ServicesPage } from '../routes/ServicesPage';

vi.mock('../providers-search.api', () => ({ searchProviders: vi.fn() }));

const provider = (id: string, businessName: string) => ({
  id,
  listingCode: `srv-${id}`,
  businessName,
  category: 'electricians' as const,
  about: '',
  locality: 'Keshwapur',
  city: 'Hubballi',
  pincode: '580023',
  experienceYears: 8,
  projectsCompleted: 40,
  ratingCount: 20,
  averageRating: 4.8,
  isVerified: true,
  publishedAt: '2026-08-17T12:00:00.000Z',
});

const ORGANIC = [provider('1', 'First organic provider'), provider('2', 'Second organic provider')];

async function renderDirectory() {
  const { searchProviders } = await import('../providers-search.api');
  vi.mocked(searchProviders).mockResolvedValue({ items: ORGANIC, total: ORGANIC.length });
  render(
    <MemoryRouter initialEntries={['/services?city=Dharwad']}>
      <ServicesPage />
    </MemoryRouter>,
  );
  return screen.findByText('First organic provider');
}

// Any test that renders the page without arranging results still needs the
// search to resolve; without this the component awaits undefined and throws.
beforeEach(async () => {
  const { searchProviders } = await import('../providers-search.api');
  vi.mocked(searchProviders).mockResolvedValue({ items: [], total: 0 });
});

describe('Services directory', () => {
  test('Plain /services opens on the service sections, and results need a choice', async () => {
    const { searchProviders } = await import('../providers-search.api');
    render(
      <MemoryRouter initialEntries={['/services']}>
        <ServicesPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Build and repair' })).toBeInTheDocument();
    expect(vi.mocked(searchProviders)).not.toHaveBeenCalled();
  });

  test('3. No "Book Now" text or booking control exists anywhere in the Services interface', () => {
    render(
      <MemoryRouter initialEntries={['/services']}>
        <ServicesPage />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/Book Now/i)).not.toBeInTheDocument();
  });

  test('5. Organic providers keep the order the server returned', async () => {
    await renderDirectory();

    const titles = within(screen.getByRole('region', { name: 'Service provider results' }))
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent ?? '');

    expect(titles.indexOf('First organic provider')).toBeLessThan(
      titles.indexOf('Second organic provider'),
    );
  });

  test('a provider shows the other sub-services it also does, by their catalogue names', async () => {
    const { searchProviders } = await import('../providers-search.api');
    vi.mocked(searchProviders).mockResolvedValue({
      items: [{ ...provider('3', 'Patil Home Repairs'), alsoCategories: ['handyman', 'lock'] }],
      total: 1,
    });
    render(
      <MemoryRouter initialEntries={['/services?city=Dharwad']}>
        <ServicesPage />
      </MemoryRouter>,
    );
    await screen.findByText('Patil Home Repairs');
    expect(screen.getByText(/Wiring & electrician • Handyman • Locksmith/)).toBeInTheDocument();
    expect(screen.getByText(/service professional found/)).toHaveTextContent('1 service professional found');
  });

  test('6. Verification shows on the providers that are verified, not as invented totals', async () => {
    await renderDirectory();

    expect(screen.getAllByText(/Verified/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/1,240\+|890\+|450\+|50,000\+/)).not.toBeInTheDocument();
  });

  test('10. The directory has no provider and expert switch or onboarding row', async () => {
    await renderDirectory();
    expect(
      screen.queryByRole('heading', { name: 'Popular service categories' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('navigation', { name: 'Services navigation' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Become a service provider' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Advertise With Us/i })).not.toBeInTheDocument();
  });

  test('11. Service providers have no rate filter: the price is agreed with them', async () => {
    await renderDirectory();
    expect(screen.queryByRole('heading', { name: 'Service rate' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Minimum fee (₹)')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Maximum fee (₹)')).not.toBeInTheDocument();
  });

  test('12. The directory makes no third-party request', async () => {
    // The directory calls our own search endpoint now — that is the point of
    // it. What must not appear is a request to anyone else.
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await renderDirectory();

    const external = fetchSpy.mock.calls
      .map(([input]) => String(input))
      .filter((url) => /^https?:\/\//.test(url));

    expect(external).toEqual([]);
    fetchSpy.mockRestore();
  });

  test('13. Nothing listed yet says so, with a way to list or to ask, not a filter to clear', async () => {
    render(
      <MemoryRouter initialEntries={['/services?city=Dharwad']}>
        <ServicesPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText('No service providers listed in Dharwad yet.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'List your business' })).toHaveAttribute(
      'href',
      '/services/list-your-business',
    );
    expect(screen.getByRole('link', { name: 'Ask for a service' })).toHaveAttribute(
      'href',
      '/services/request',
    );
    expect(screen.queryByText(/match these filters/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  test('14. A filtered search with no results still offers to clear the filters', async () => {
    render(
      <MemoryRouter initialEntries={['/services?city=Dharwad&category=plumbers']}>
        <ServicesPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('No providers match these filters.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
  });
});
