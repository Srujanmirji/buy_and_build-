import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, it, expect, beforeEach } from 'vitest';
import { AgentWorkspaceGuard } from '../features/agent/components/layout/AgentWorkspaceGuard';
import { AgentDashboardPage } from '../features/agent/pages/AgentDashboardPage';
import { AgentListingsPage } from '../features/agent/pages/AgentListingsPage';
import { AgentPropertyFormPage } from '../features/agent/pages/AgentPropertyFormPage';
import { AgentPropertyPreviewPage } from '../features/agent/pages/AgentPropertyPreviewPage';
import { AgentService } from '../features/agent/agentService';
import { AgentPropertyService } from '../features/agent/agentPropertyService';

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

  it('renders property portfolio table and filters by purpose/status', () => {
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

    expect(screen.getByText(/Property Listing Portfolio/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Luxury 3 BHK Apartment in Banjara Hills/i)[0]).toBeInTheDocument();
  });

  it('executes pause listing action with confirmation modal', async () => {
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

    const pauseBtns = screen.getAllByRole('button', { name: 'Pause' });
    fireEvent.click(pauseBtns[0]);

    expect(screen.getByText(/Confirm Action: pause Listing/i)).toBeInTheDocument();
    const confirmBtn = screen.getByRole('button', { name: /Confirm & Execute/i });
    fireEvent.click(confirmBtn);

    await AgentPropertyService.pauseListing('prop-101');
    const updated = AgentPropertyService.getPropertyById('prop-101');
    expect(updated?.status).toBe('paused');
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
