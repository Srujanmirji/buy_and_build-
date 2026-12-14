import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AgentWorkspaceGuard } from '../components/layout/AgentWorkspaceGuard';
import { AgentDashboardPage } from '../routes/AgentDashboardPage';
import { createDraft, saveDraft } from '../agent-drafts.store';
import { AgentListingsPage } from '../routes/AgentListingsPage';
import { AgentPropertyFormPage } from '../routes/AgentPropertyFormPage';
import { AgentPropertyPreviewPage } from '../routes/AgentPropertyPreviewPage';
import { setSession } from '../../../shared/stores/session.store';

// The listings page reads from the API now; in jsdom nothing answers it.
vi.mock('../../../shared/api/listings.api', () => ({
  fetchMyListings: vi.fn(),
  submitListing: vi.fn(),
}));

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
    // A browser that visited before still holds the old seeded sample listings.
    localStorage.setItem('buybuild_agent_listings_v1', JSON.stringify([{ id: 'sample' }]));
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
    expect(localStorage.getItem('buybuild_agent_listings_v1')).toBeNull();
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
      await screen.findByText(/Taken down: Photos do not match the address/i),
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
    // The preview shows an unsent draft from this browser.
    const draft = createDraft('sale');
    saveDraft({
      ...draft,
      basicDetails: { ...draft.basicDetails, title: 'Luxury 3 BHK Apartment in Banjara Hills' },
    });

    render(
      <MemoryRouter initialEntries={[`/agent/listings/${draft.id}/preview`]}>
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
  it('does not pretend to upload the authorisation letter, and says where it goes', async () => {
    const draft = createDraft('sale');
    saveDraft({ ...draft, basicDetails: { ...draft.basicDetails, title: '3 BHK' } });

    const { container } = render(
      <MemoryRouter initialEntries={[`/agent/listings/${draft.id}/edit`]}>
        <Routes>
          <Route
            path="/agent/listings/:listingId/edit"
            element={
              <AgentWorkspaceGuard>
                <AgentPropertyFormPage />
              </AgentWorkspaceGuard>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText(/1. Listing Purpose & Property Type/i);
    for (let step = 1; step < 8; step += 1) fireEvent.click(screen.getByRole('button', { name: /Next Step →/i }));

    expect(screen.getByText(/8. Property Authorization/i)).toBeInTheDocument();
    expect(screen.getByText(/authorisation letter after you publish/i)).toBeInTheDocument();
    expect(container.querySelector('input[type="file"]')).toBeNull();
  });

  it('asks for the authorisation letter while a new listing waits for approval', async () => {
    const { fetchMyListings } = await import('../../../shared/api/listings.api');
    vi.mocked(fetchMyListings).mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={['/agent/listings?published=BB-0042&waiting=1']}>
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

    const notice = await screen.findByText(/BB-0042 is waiting for approval/);
    expect(notice).toHaveTextContent(/authorisation letter/i);
    expect(notice).toHaveTextContent(/Edit details/);
    // Nothing else on the page says it is already live.
    expect(screen.queryByText(/publish immediately|goes live straight away/i)).not.toBeInTheDocument();
  });

  it('asks for the RERA number of an under-construction sale, and will not submit without it', async () => {
    const { submitListing } = await import('../../../shared/api/listings.api');
    const draft = createDraft('sale');
    saveDraft({ ...draft, basicDetails: { ...draft.basicDetails, title: '3 BHK', constructionStatus: 'under_construction' } });

    render(
      <MemoryRouter initialEntries={[`/agent/listings/${draft.id}/edit`]}>
        <Routes>
          <Route
            path="/agent/listings/:listingId/edit"
            element={
              <AgentWorkspaceGuard>
                <AgentPropertyFormPage />
              </AgentWorkspaceGuard>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText(/1. Listing Purpose & Property Type/i);
    for (let step = 1; step < 4; step += 1) fireEvent.click(screen.getByRole('button', { name: /Next Step →/i }));
    expect(screen.getByLabelText('RERA registration number')).toBeRequired();

    for (let step = 4; step < 10; step += 1) fireEvent.click(screen.getByRole('button', { name: /Next Step →/i }));
    fireEvent.click(screen.getByRole('button', { name: /Submit Listing for Moderation Review/i }));

    expect(await screen.findByText(/Add the RERA registration number in step 4/)).toBeInTheDocument();
    expect(submitListing).not.toHaveBeenCalled();
  });
});
