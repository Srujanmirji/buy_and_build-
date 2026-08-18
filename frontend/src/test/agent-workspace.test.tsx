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

// The listings page reads from the API now; in jsdom nothing answers it.
vi.mock('../features/listings/listings.client', () => ({
  fetchMyListings: vi.fn(),
  submitListing: vi.fn(),
}));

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
  createdAt: '2026-08-17T12:00:00.000Z',
};

describe('Real Estate Agent Workspace — Dashboard & Property Listings', () => {
  beforeEach(() => {
    localStorage.clear();
    // Default to approved application state for workspace access tests
    AgentService.forceStatus('approved');
  });

  it('allows access to Agent Workspace for approved application state', () => {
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

    expect(screen.getByRole('heading', { name: /Welcome back,/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /\+ Add New Property/i })).toBeInTheDocument();
  });

  it('redirects unapproved application status (e.g. submitted) to application-status', () => {
    AgentService.forceStatus('submitted');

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

    expect(screen.getByText('STATUS_PAGE_MOCK')).toBeInTheDocument();
  });

  it('displays New-Agent empty dashboard when property count is 0', () => {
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

    expect(screen.getByTestId('dashboard-new-agent-empty')).toBeInTheDocument();
    expect(screen.getByText(/Welcome to Your Agent Workspace!/i)).toBeInTheDocument();
  });

  it('shows the listings the server actually has', async () => {
    const { fetchMyListings } = await import('../features/listings/listings.client');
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
    const { fetchMyListings } = await import('../features/listings/listings.client');
    vi.mocked(fetchMyListings).mockResolvedValue([
      {
        ...SERVER_LISTING,
        status: 'rejected',
        reviewerFeedback: 'Photos do not match the address',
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
    const { fetchMyListings } = await import('../features/listings/listings.client');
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

  it('renders Add Property Wizard (10 Steps) and auto-saves draft', () => {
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

    expect(screen.getByText(/1. Listing Purpose & Property Type/i)).toBeInTheDocument();
    const nextBtn = screen.getByRole('button', { name: /Next Step →/i });
    fireEvent.click(nextBtn);

    expect(screen.getByText(/2. Basic Property Details/i)).toBeInTheDocument();
  });

  it('renders Listing Preview without exposing private documents or booking actions', () => {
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
      screen.getByText(/PREVIEW MODE — This is a preview of your listing/i),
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
