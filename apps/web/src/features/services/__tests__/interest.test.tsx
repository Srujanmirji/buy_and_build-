import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { InterestDialog } from '../components/InterestDialog';
import { AccountBusinessPage } from '../../account/routes/AccountBusinessPage';
import { AccountInterestsPage } from '../../account/routes/AccountInterestsPage';

const session = vi.hoisted(() => ({ current: null as null | { user: { id: string } } }));
vi.mock('../../../shared/stores/session.store', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../shared/stores/session.store')>()),
  useSession: () => session.current,
}));

vi.mock('../../../shared/api/businesses.api', () => ({ myBusinesses: vi.fn() }));

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

afterEach(() => {
  vi.unstubAllGlobals();
  session.current = null;
});

describe('I’m interested', () => {
  it('sends only the chosen service and area, and shows the new count', async () => {
    session.current = { user: { id: 'customer' } };
    const fetchMock = vi.fn(() => json({ interestCount: 24 }, 201));
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <InterestDialog
          listingCode="SRV-2026-000001"
          businessName="Vijay Plumbing"
          services={['Leak repair', 'Water tank']}
          interestCount={23}
          onClose={() => undefined}
        />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'Water tank' }));
    await user.click(screen.getByRole('button', { name: 'Yes, I’m interested' }));

    expect(await screen.findByText('Interest sent!')).toBeInTheDocument();
    expect(screen.getByText(/1 of 24 people/)).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/v1/providers/SRV-2026-000001/interest');
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.service).toBe('Water tank');
    expect(Object.keys(body).every((key) => key === 'service' || key === 'area')).toBe(true);
  });

  it('shows a trade’s corrected name and sends the words the business’s counts go by', async () => {
    session.current = { user: { id: 'customer' } };
    const fetchMock = vi.fn(() => json({ interestCount: 1 }, 201));
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <InterestDialog
          listingCode="SRV-2026-000001"
          businessName="Vijay Repairs"
          services={['Handyman', 'Wiring & Elecrtician']}
          onClose={() => undefined}
        />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'Wiring & electrician' }));
    await user.click(screen.getByRole('button', { name: 'Yes, I’m interested' }));

    expect(await screen.findByText('Interest sent!')).toBeInTheDocument();
    expect(screen.getByText(/is looking for: Wiring & electrician\.$/)).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({ service: 'Wiring & Elecrtician' });
  });

  it.each(['AC technician', 'CCTV installation', 'RO water purifier repair'])(
    'keeps the capitals of %s',
    async (service) => {
      session.current = { user: { id: 'customer' } };
      vi.stubGlobal(
        'fetch',
        vi.fn(() => json({ interestCount: 1 }, 201)),
      );
      render(
        <MemoryRouter>
          <InterestDialog
            listingCode="SRV-2026-000001"
            businessName="Vijay Repairs"
            services={[service]}
            onClose={() => undefined}
          />
        </MemoryRouter>,
      );
      await userEvent.click(screen.getByRole('button', { name: 'Yes, I’m interested' }));
      expect(
        await screen.findByText((text) => text.endsWith(`is looking for: ${service}.`)),
      ).toBeInTheDocument();
    },
  );

  it('asks a visitor to sign in before anything is sent', async () => {
    const fetchMock = vi.fn(() => json({ interestCount: 1 }, 201));
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <InterestDialog
          listingCode="SRV-2026-000001"
          businessName="Vijay Plumbing"
          services={['Leak repair']}
          onClose={() => undefined}
        />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'Yes, I’m interested' }));

    expect(await screen.findByText('Sign in to show interest')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Business dashboard', () => {
  const business = {
    id: '11111111-1111-4111-8111-111111111111',
    listingCode: 'SRV-2026-000001',
    businessName: 'Hubli Plumbing Works',
    category: 'plumbers',
    locality: 'Deshpande Nagar',
    city: 'Dharwad',
    experienceYears: 5,
    projectsCompleted: 200,
    ratingCount: 0,
    averageRating: null,
    isVerified: true,
  };

  it('shows how many are interested but nobody’s name on a free listing', async () => {
    const { myBusinesses } = await import('../../../shared/api/businesses.api');
    vi.mocked(myBusinesses).mockResolvedValue([business] as never);
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        json({
          thisMonth: 23,
          lastMonth: 14,
          thisWeek: 6,
          today: 2,
          topService: { name: 'Leak repair', count: 11 },
          topArea: { name: 'Vidyagiri', count: 9 },
          areas: [{ name: 'Vidyagiri', count: 9 }],
          recent: [
            { service: 'Leak repair', area: 'Vidyagiri', createdAt: new Date().toISOString() },
          ],
        }),
      ),
    );

    render(
      <MemoryRouter>
        <AccountBusinessPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('23')).toBeInTheDocument();
    expect(screen.getByText('Name hidden')).toBeInTheDocument();
    expect(screen.getByText(/Interested in Leak repair · Vidyagiri/)).toBeInTheDocument();
    // BnB Assured cannot be bought yet: no price, nothing to subscribe to.
    const upsell = screen.getByRole('region', { name: /your service/ });
    expect(upsell).toHaveTextContent(/coming soon/i);
    expect(upsell).not.toHaveTextContent(/₹|subscribe/i);
    expect(
      within(upsell).getByRole('link', { name: /What BnB Assured will include/ }),
    ).toHaveAttribute('href', '/services/plans');
  });

  it('invites someone with no business to list one', async () => {
    const { myBusinesses } = await import('../../../shared/api/businesses.api');
    vi.mocked(myBusinesses).mockResolvedValue([]);

    render(
      <MemoryRouter>
        <AccountBusinessPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('link', { name: 'List my business' })).toHaveAttribute(
      'href',
      '/services/list-your-business',
    );
  });
});

describe('My interests', () => {
  it('lists the businesses a customer showed interest in', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        json([
          {
            listingCode: 'SRV-2026-000001',
            businessName: 'Vijay Plumbing',
            category: 'plumbers',
            service: 'Leak repair',
            createdAt: new Date().toISOString(),
          },
        ]),
      ),
    );

    render(
      <MemoryRouter>
        <AccountInterestsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Vijay Plumbing')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /View profile/ })).toHaveAttribute(
      'href',
      '/services/SRV-2026-000001',
    );
  });

  it('says so when there are none, and when loading fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => json([])),
    );
    const { unmount } = render(
      <MemoryRouter>
        <AccountInterestsPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('No interests yet.')).toBeInTheDocument();
    unmount();

    vi.stubGlobal(
      'fetch',
      vi.fn(() => json({ title: 'Down' }, 500)),
    );
    render(
      <MemoryRouter>
        <AccountInterestsPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
  });
});
