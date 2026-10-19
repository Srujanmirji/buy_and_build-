import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AgentWorkspaceGuard } from '../features/agent/components/layout/AgentWorkspaceGuard';
import { AgentDashboardPage } from '../features/agent/pages/AgentDashboardPage';
import { AgentListingsPage } from '../features/agent/pages/AgentListingsPage';
import { AgentPropertyFormPage } from '../features/agent/pages/AgentPropertyFormPage';
import { AgentPropertyPreviewPage } from '../features/agent/pages/AgentPropertyPreviewPage';
import { AgentService } from '../features/agent/agentService';
import { AgentPropertyService } from '../features/agent/agentPropertyService';
import { setSession } from '../lib/sessionStore';

// The listings page reads from the API now; in jsdom nothing answers it.
vi.mock('../features/listings/listings.api', () => ({
  fetchMyListings: vi.fn(),
  submitListing: vi.fn(),
}));

/**
 * The workspace guard asks the server whether this account is an approved
 * agent. It used to read localStorage, which is why these tests set an
 * application status — that no longer opens anything.
 */
vi.mock('../features/agent/agent.api', () => ({ fetchAgentStanding: vi.fn() }));

const APPROVED = {
  isAgent: true, isApproved: true, isRemoved: false,
  agentCode: 'BNBLIVE1', agentName: 'Rajesh Kumar',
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
    const { fetchAgentStanding } = await import('../features/agent/agent.api');
    vi.mocked(fetchAgentStanding).mockResolvedValue(APPROVED);
    AgentService.forceStatus('approved');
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
    // Setting a localStorage status no longer opens anything; the server
    // decides, and here it says the application is still waiting.
    AgentService.forceStatus('submitted');
    const { fetchAgentStanding } = await import('../features/agent/agent.api');
    vi.mocked(fetchAgentStanding).mockResolvedValue({
      isAgent: true, isApproved: false, isRemoved: false,
      agentCode: null, agentName: null,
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
    AgentService.forceStatus('approved');
    const { fetchAgentStanding } = await import('../features/agent/agent.api');
    vi.mocked(fetchAgentStanding).mockResolvedValue({
      isAgent: false, isApproved: false, isRemoved: false,
      agentCode: null, agentName: null,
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

  it('displays New-Agent empty dashboard when property count is 0', async () => {
    AgentPropertyService.saveProperties([]);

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
  });

  it('shows the listings the server actually has', async () => {
    const { fetchMyListings } = await import('../features/listings/listings.api');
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

    expect(
      await screen.findByText(/Luxury 3 BHK Apartment in Banjara Hills/i),
    ).toBeInTheDocument();
    // Posted listings are live straight away, not queued for approval.
    expect(screen.getByText('Live')).toBeInTheDocument();
  });

  it('tells a seller why their listing was taken down', async () => {
    // Without the reviewer's note the listing simply vanishes and the seller
    // has no idea what to fix.
    const { fetchMyListings } = await import('../features/listings/listings.api');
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

    expect(await screen.findByText(/Taken down: Photos do not match the address/i)).toBeInTheDocument();
  });

  it('surfaces a load failure instead of showing an empty portfolio', async () => {
    const { fetchMyListings } = await import('../features/listings/listings.api');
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

  it('renders Add Property Wizard (10 Steps) and auto-saves draft', async () => {
    render(
      <MemoryRouter initialEntries={['/agent/listings/new']}>
        <Routes>
          <Route
            path="/agent/listings/new"
            element={
              <AgentWorkspaceGuard>
                <AgentPropertyFormPage />
              </AgentWorkspaceGuard>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/1. Listing Purpose & Property Type/i)).toBeInTheDocument();
    const nextBtn = screen.getByRole('button', { name: /Next Step →/i });
    fireEvent.click(nextBtn);

    expect(screen.getByText(/2. Basic Property Details/i)).toBeInTheDocument();
  });

  it('renders Listing Preview without exposing private documents or booking actions', async () => {
    render(
      <MemoryRouter initialEntries={['/agent/listings/prop-101/preview']}>
        <Routes>
          <Route
            path="/agent/listings/:listingId/preview"
            element={
              <AgentWorkspaceGuard>
                <AgentPropertyPreviewPage />
              </AgentWorkspaceGuard>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/PREVIEW MODE — This is a preview of your listing/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Luxury 3 BHK Apartment in Banjara Hills/i)).toBeInTheDocument();

    // Verify absence of forbidden booking/visit scheduling controls
    expect(screen.queryByRole('button', { name: /Book Now/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Schedule Visit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reserve Property/i })).not.toBeInTheDocument();

    // Verify absence of private documents
    expect(screen.queryByText(/Exclusive_Agent_Authorization_Letter.pdf/i)).not.toBeInTheDocument();
  });
});
