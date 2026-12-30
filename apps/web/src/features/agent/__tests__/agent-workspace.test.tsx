import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes, useLocation } from 'react-router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AgentWorkspaceGuard } from '../components/layout/AgentWorkspaceGuard';
import { AgentDashboardPage } from '../routes/AgentDashboardPage';
import { AgentListingsPage } from '../routes/AgentListingsPage';
import { AgentListingRedirect } from '../routes/AgentListingRedirect';
import { setSession } from '../../../shared/stores/session.store';

// The listings page reads from the API now; in jsdom nothing answers it.
// The listings page reads a page at a time; here a page is whatever fetchMyListings is set to give.
vi.mock('../../../shared/api/listings.api', () => {
  const fetchMyListings = vi.fn();
  return {
    fetchMyListings,
    fetchMyListingsPage: async (offset = 0) => {
      const items = ((await fetchMyListings()) ?? []) as unknown[];
      return { items: items.slice(offset, offset + 100), total: items.length };
    },
  };
});

/**
 * The workspace guard asks the server whether this account is an approved
 * agent. It used to read localStorage, which is why these tests set an
 * application status — that no longer opens anything.
 */
vi.mock('../agent.api', () => ({
  fetchAgentStanding: vi.fn(),
  // The dashboard's RERA card; its own tests are in agent-rera.test.tsx.
  fetchMyAgentApplication: vi.fn(async () => null),
  setMyAgentRera: vi.fn(),
}));

const APPROVED = {
  isAgent: true,
  isApproved: true,
  isRemoved: false,
  agentCode: 'BNBLIVE1',
  agentName: 'Rajesh Kumar',
};

const SERVER_LISTING = {
  id: 'listing-1',
  listingCode: 'PROP-2026-000001',
  title: 'Luxury 3 BHK Apartment in Banjara Hills',
  purpose: 'sale' as const,
  propertyType: 'apartment',
  status: 'published',
  localityPublic: 'Banjara Hills',
  city: 'Hyderabad',
  state: 'Telangana',
  pincode: '500034',
  salePricePaise: 16500000000,
  monthlyRentPaise: null,
  referralCode: null,
  reviewerFeedback: null,
  isVerified: false,
  createdAt: '2026-08-17T12:00:00.000Z',
};

describe('Real Estate Agent Workspace — Dashboard & Property Listings', () => {
  beforeEach(async () => {
    localStorage.clear();
    // A signed-in account, and a server that says it is an approved agent.
    setSession({ id: 'user-1', name: 'Rajesh Kumar', isOnboarded: true } as never, 'buyer');
    const { fetchAgentStanding } = await import('../agent.api');
    vi.mocked(fetchAgentStanding).mockResolvedValue(APPROVED);
    const { fetchMyListings } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchMyListings).mockResolvedValue([]);
  });

  it('allows access to Agent Workspace for approved application state', async () => {
    render(
      <MemoryRouter initialEntries={['/agent/dashboard']}>
        <Routes>
          <Route
            path="/agent/dashboard"
            element={
              <AgentWorkspaceGuard>
                <AgentDashboardPage />
              </AgentWorkspaceGuard>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /Welcome back,/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /\+ Add New Property/i })).toBeInTheDocument();
  });

  it('sends an account that is not an approved agent somewhere it can act', async () => {
    // The server decides, and here it says the application is still waiting.
    const { fetchAgentStanding } = await import('../agent.api');
    vi.mocked(fetchAgentStanding).mockResolvedValue({
      isAgent: true,
      isApproved: false,
      isRemoved: false,
      agentCode: null,
      agentName: null,
    });

    render(
      <MemoryRouter initialEntries={['/agent/dashboard']}>
        <Routes>
          <Route
            path="/agent/dashboard"
            element={
              <AgentWorkspaceGuard>
                <AgentDashboardPage />
              </AgentWorkspaceGuard>
            }
          />
          <Route path="/agent/application-status" element={<div>STATUS_PAGE_MOCK</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByTestId('agent-access-blocked')).toBeInTheDocument();
    expect(screen.getByText(/still being reviewed/i)).toBeInTheDocument();
  });

  it('will not open the workspace for a browser that just claims to be an agent', async () => {
    // The old guard read localStorage, so one key in DevTools was enough.
    localStorage.setItem('buybuild_agent_application_v2', JSON.stringify({ status: 'approved' }));
    const { fetchAgentStanding } = await import('../agent.api');
    vi.mocked(fetchAgentStanding).mockResolvedValue({
      isAgent: false,
      isApproved: false,
      isRemoved: false,
      agentCode: null,
      agentName: null,
    });

    render(
      <MemoryRouter initialEntries={['/agent/dashboard']}>
        <Routes>
          <Route
            path="/agent/dashboard"
            element={
              <AgentWorkspaceGuard>
                <AgentDashboardPage />
              </AgentWorkspaceGuard>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByTestId('agent-access-blocked')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Welcome back,/i })).not.toBeInTheDocument();
  });

  it("counts the agent's real listings and shows no sample data", async () => {
    const { fetchMyListings } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchMyListings).mockResolvedValue([
      { ...SERVER_LISTING, status: 'published' },
      { ...SERVER_LISTING, id: 'second', status: 'pending_review' },
    ]);

    render(
      <MemoryRouter initialEntries={['/agent/dashboard']}>
        <Routes>
          <Route
            path="/agent/dashboard"
            element={
              <AgentWorkspaceGuard>
                <AgentDashboardPage />
              </AgentWorkspaceGuard>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('ACTIVE PUBLISHED')).toBeInTheDocument();
    expect(
      screen.queryByText(/HITEC City|Phone Reveals|last updated 7 days ago/),
    ).not.toBeInTheDocument();
  });

  it('asks an approved agent for their RERA number on the dashboard', async () => {
    const { fetchMyAgentApplication } = await import('../agent.api');
    vi.mocked(fetchMyAgentApplication).mockResolvedValueOnce({
      referenceNumber: 'BNB-AGENT-0001',
      status: 'approved',
      agentType: 'independent_agent',
      primaryCity: 'Hyderabad',
      submittedAt: null,
      reviewerFeedback: null,
      reraNumber: null,
      reraState: null,
      reraVerifiedAt: null,
    });
    render(
      <MemoryRouter>
        <AgentDashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Add your RERA number' })).toBeInTheDocument();
  });

  it('displays New-Agent empty dashboard when property count is 0', async () => {
    const { fetchMyListings } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchMyListings).mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={['/agent/dashboard']}>
        <Routes>
          <Route
            path="/agent/dashboard"
            element={
              <AgentWorkspaceGuard>
                <AgentDashboardPage />
              </AgentWorkspaceGuard>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByTestId('dashboard-new-agent-empty')).toBeInTheDocument();
    expect(screen.getByText(/Welcome to Your Agent Workspace!/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Property →' })).toBeInTheDocument();
    // Notifications reach the inbox and the app, never email: promise none.
    expect(screen.queryByText(/email alerts/i)).not.toBeInTheDocument();
  });

  // The onboarding wizard sends an approved agent to their status page, so
  // nothing here may offer to edit or preview a profile there.
  it.each([
    ['no listings', []],
    ['a listing', [SERVER_LISTING]],
  ])('offers no profile page that does not exist, with %s', async (_, listings) => {
    const { fetchMyListings } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchMyListings).mockResolvedValue(listings);
    const { container } = render(
      <MemoryRouter>
        <AgentDashboardPage />
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { name: /Welcome back,/i });
    expect(container.querySelector('a[href^="/agent/onboarding"]')).toBeNull();
    expect(screen.queryByRole('button', { name: /profile|preferences/i })).not.toBeInTheDocument();
  });

  it('shows the listings the server actually has', async () => {
    const { fetchMyListings } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchMyListings).mockResolvedValue([SERVER_LISTING]);

    render(
      <MemoryRouter initialEntries={['/agent/listings']}>
        <Routes>
          <Route
            path="/agent/listings"
            element={
              <AgentWorkspaceGuard>
                <AgentListingsPage />
              </AgentWorkspaceGuard>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Luxury 3 BHK Apartment in Banjara Hills/i)).toBeInTheDocument();
    // Posted listings are live straight away, not queued for approval.
    expect(screen.getByText('Live')).toBeInTheDocument();
  });

  // A hundred cards render slowly under a loaded parallel run; the default 1s wait flaked.
  const SLOW_RENDER = { timeout: 8_000 };

  it('pages past the first 100 listings, so the oldest can still be managed', async () => {
    const { fetchMyListings } = await import('../../../shared/api/listings.api');
    // Drafts: the lightest card, and the oldest is the one the API used to drop.
    const drafts = Array.from({ length: 101 }, (_, index) => ({
      ...SERVER_LISTING,
      id: `draft-${index}`,
      status: 'draft',
      title: index === 100 ? 'The oldest draft' : `Draft ${index}`,
    }));
    vi.mocked(fetchMyListings).mockResolvedValue(drafts);

    render(
      <MemoryRouter initialEntries={['/agent/listings']}>
        <AgentListingsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Showing 100 of 101 listings', undefined, SLOW_RENDER)).toBeInTheDocument();
    expect(screen.getByText(/101 total/)).toBeInTheDocument();
    expect(screen.queryByText('The oldest draft')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show more listings' }));
    expect(await screen.findByText('The oldest draft', undefined, SLOW_RENDER)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more listings' })).not.toBeInTheDocument();
  }, 20_000);

  it('tells a seller why their listing was taken down', async () => {
    // Without the reviewer's note the listing simply vanishes and the seller
    // has no idea what to fix.
    const { fetchMyListings } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchMyListings).mockResolvedValue([
      {
        ...SERVER_LISTING,
        status: 'rejected',
        reviewerFeedback: 'Photos do not match the address',
        isVerified: false,
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/agent/listings']}>
        <Routes>
          <Route
            path="/agent/listings"
            element={
              <AgentWorkspaceGuard>
                <AgentListingsPage />
              </AgentWorkspaceGuard>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/Photos do not match the address/i),
    ).toBeInTheDocument();
  });

  it('says Expired, not the raw status, and offers Renew', async () => {
    const { fetchMyListings } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchMyListings).mockResolvedValue([
      { ...SERVER_LISTING, status: 'expired', expiresAt: null },
    ]);

    render(
      <MemoryRouter initialEntries={['/agent/listings']}>
        <Routes>
          <Route
            path="/agent/listings"
            element={
              <AgentWorkspaceGuard>
                <AgentListingsPage />
              </AgentWorkspaceGuard>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Expired')).toBeInTheDocument();
    expect(screen.queryByText('expired')).toBeNull();
    expect(screen.getByRole('button', { name: 'Renew' })).toBeInTheDocument();
  });

  it('surfaces a load failure instead of showing an empty portfolio', async () => {
    const { fetchMyListings } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchMyListings).mockRejectedValue(new Error('Your session has expired'));

    render(
      <MemoryRouter initialEntries={['/agent/listings']}>
        <Routes>
          <Route
            path="/agent/listings"
            element={
              <AgentWorkspaceGuard>
                <AgentListingsPage />
              </AgentWorkspaceGuard>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByTestId('listings-error')).toBeInTheDocument();
    expect(screen.queryByText(/You have not posted anything yet/i)).not.toBeInTheDocument();
  });

  it('lists a draft and a waiting listing, and resumes the draft in the shared form', async () => {
    const { fetchMyListings } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchMyListings).mockResolvedValue([
      { ...SERVER_LISTING, id: 'draft-1', title: '', listingCode: 'PROP-DRAFT', status: 'draft' },
      { ...SERVER_LISTING, id: 'wait-1', status: 'pending_review' },
      SERVER_LISTING,
    ]);

    render(
      <MemoryRouter initialEntries={['/agent/listings']}>
        <Routes>
          <Route path="/agent/listings" element={<AgentListingsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Untitled draft')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue this draft' })).toHaveAttribute(
      'href',
      '/properties/post?draft=draft-1',
    );
    expect(screen.getByText('Waiting for approval')).toBeInTheDocument();
    expect(screen.getByText(/authorisation letter on the last step/i)).toBeInTheDocument();
    // A posted listing is edited in the shared form, not a second one.
    expect(screen.getAllByRole('link', { name: 'Edit details' }).map((link) => link.getAttribute('href'))).toEqual([
      '/properties/edit/wait-1',
      '/properties/edit/listing-1',
    ]);
  });

  it('offers a way to post as a builder', async () => {
    render(
      <MemoryRouter initialEntries={['/agent/listings']}>
        <Routes>
          <Route path="/agent/listings" element={<AgentListingsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('link', { name: /Add as a builder/i })).toHaveAttribute(
      'href',
      '/agent/listings/new?role=builder',
    );
  });
});

/** Where an agent address lands: the shared form's path, query and the way back. */
function Landing() {
  const { pathname, search, state } = useLocation();
  return <p data-testid="landing">{`${pathname}${search} ${JSON.stringify(state)}`}</p>;
}

function openAgentAddress(address: string) {
  render(
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route path="/agent/listings/new" element={<AgentListingRedirect />} />
        <Route path="/agent/listings/:listingId/edit" element={<AgentListingRedirect />} />
        <Route path="/agent/listings/:listingId" element={<AgentListingRedirect />} />
        <Route path="/properties/*" element={<Landing />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('the agent portal addresses for the shared post form', () => {
  beforeEach(() => {
    setSession({ id: 'user-1', name: 'Rajesh Kumar', isOnboarded: true } as never, 'buyer');
  });

  const BACK = '{"returnTo":"/agent/listings"}';

  it('opens the form with the agent role chosen, and a way back', async () => {
    openAgentAddress('/agent/listings/new');
    expect(await screen.findByTestId('landing')).toHaveTextContent(`/properties/post?role=agent ${BACK}`);
  });

  it.each(['/agent/listings/new?role=agent', '/agent/listings/L1/edit'])(
    'asks for the form once from %s while it loads, however often the page draws',
    async (address) => {
      let finish = () => {};
      const loaded = new Promise<null>((resolve) => (finish = () => resolve(null)));
      const load = vi.fn(() => loaded);
      const router = createMemoryRouter(
        [
          { path: '/agent/listings/new', element: <AgentListingRedirect /> },
          { path: '/agent/listings/:listingId/edit', element: <AgentListingRedirect /> },
          { path: '/properties/*', loader: load, element: <Landing /> },
        ],
        { initialEntries: [address] },
      );
      const page = () => (
        <>
          <RouterProvider router={router} />
        </>
      );
      const { rerender } = render(page());
      await waitFor(() => expect(load).toHaveBeenCalled());
      act(() => setSession({ id: 'user-1', name: 'Rajesh K', isOnboarded: true } as never, 'buyer'));
      rerender(page());
      expect(load).toHaveBeenCalledTimes(1);
      finish();
      expect(await screen.findByTestId('landing')).toBeInTheDocument();
    },
  );

  it('opens it as a builder when asked', async () => {
    openAgentAddress('/agent/listings/new?role=builder');
    expect(await screen.findByTestId('landing')).toHaveTextContent(`/properties/post?role=builder ${BACK}`);
  });

  it("opens it as a builder for a builder representative's own account", async () => {
    const { fetchMyAgentApplication } = await import('../agent.api');
    vi.mocked(fetchMyAgentApplication).mockResolvedValueOnce({
      referenceNumber: 'BNB-AGENT-0002',
      status: 'approved',
      agentType: 'builder_representative',
      primaryCity: 'Hubballi',
      submittedAt: null,
      reviewerFeedback: null,
    });
    openAgentAddress('/agent/listings/new');
    expect(await screen.findByTestId('landing')).toHaveTextContent(`/properties/post?role=builder ${BACK}`);
  });

  it.each(['/agent/listings/abc-1', '/agent/listings/abc-1/edit'])('sends %s to the shared edit page', async (address) => {
    openAgentAddress(address);
    expect(await screen.findByTestId('landing')).toHaveTextContent(`/properties/edit/abc-1 ${BACK}`);
  });
});
