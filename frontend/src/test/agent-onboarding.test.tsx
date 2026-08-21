import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, it, expect, beforeEach } from 'vitest';
import { AgentIntroPage } from '../features/agent/pages/AgentIntroPage';
import { AgentLoginPage } from '../features/agent/pages/AgentLoginPage';
import { AgentOnboardingPage } from '../features/agent/pages/AgentOnboardingPage';
import { AgentSubmittedPage } from '../features/agent/pages/AgentSubmittedPage';
import { AgentStatusPage } from '../features/agent/pages/AgentStatusPage';
import { AgentService } from '../features/agent/agentService';

describe('Real Estate Agent Onboarding Journey', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders Agent Intro Page (/agent) with hero section and CTA buttons', () => {
    render(
      <MemoryRouter initialEntries={['/agent']}>
        <Routes>
          <Route path="/agent" element={<AgentIntroPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: /Grow Your Property Business with Buy N Build/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Become an Agent/i })).toBeInTheDocument();
  });

  it('sends /agent/login to the ordinary sign-in rather than authenticating on its own', () => {
    // The page used to take a phone or an email, ignore both, and walk into
    // agent onboarding — it authenticated nobody. An agent is a person with a
    // Buy N Build account, not a separate kind of login.
    render(
      <MemoryRouter initialEntries={['/agent/login']}>
        <Routes>
          <Route path="/agent/login" element={<AgentLoginPage />} />
          <Route path="/auth" element={<div>THE REAL SIGN IN</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('THE REAL SIGN IN')).toBeInTheDocument();
  });

  it('renders Step 1 (Agent Type) in Onboarding Shell with 6 subtype options', () => {
    render(
      <MemoryRouter initialEntries={['/agent/onboarding/agent-type']}>
        <Routes>
          <Route path="/agent/onboarding/:stepId" element={<AgentOnboardingPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: /Select Your Real Estate Agent Profile Type/i }),
    ).toBeInTheDocument();

    expect(screen.getByText('Independent Agent')).toBeInTheDocument();
    expect(screen.getByText('Agency Owner / Principal Broker')).toBeInTheDocument();
    expect(screen.getByText('Agency Team Member / Associate')).toBeInTheDocument();
  });

  it('masks Aadhaar and PAN numbers in Identity Step (Step 4)', () => {
    render(
      <MemoryRouter initialEntries={['/agent/onboarding/identity']}>
        <Routes>
          <Route path="/agent/onboarding/:stepId" element={<AgentOnboardingPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const aadhaarInput = screen.getByLabelText(/Aadhaar Number \(Masked\)/i) as HTMLInputElement;
    const panInput = screen.getByLabelText(/PAN Number \(Masked\)/i) as HTMLInputElement;

    expect(aadhaarInput.value).toContain('••••');
    expect(panInput.value).toContain('••••');
  });

  it('prohibits visit scheduling and appointment booking in Contact Preferences (Step 8)', () => {
    render(
      <MemoryRouter initialEntries={['/agent/onboarding/contact-preferences']}>
        <Routes>
          <Route path="/agent/onboarding/:stepId" element={<AgentOnboardingPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText(/Reveal Phone Number/i)).toBeInTheDocument();
    expect(screen.getByText(/Email Enquiries/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Enable appointment booking/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Enable visit scheduling/i)).not.toBeInTheDocument();
  });

  it('renders Submitted Page (/agent/application-submitted) with reference ID', () => {
    render(
      <MemoryRouter initialEntries={['/agent/application-submitted']}>
        <Routes>
          <Route path="/agent/application-submitted" element={<AgentSubmittedPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: /Real Estate Agent Application Received/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/AGT-2026-88412/i)).toBeInTheDocument();
  });

  it('renders Status Page (/agent/application-status) and simulates status variants', () => {
    render(
      <MemoryRouter initialEntries={['/agent/application-status']}>
        <Routes>
          <Route path="/agent/application-status" element={<AgentStatusPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /Agent Application Status/i })).toBeInTheDocument();

    const approvedBtn = screen.getByRole('button', { name: 'Approved' });
    fireEvent.click(approvedBtn);

    expect(
      screen.getByText(/Welcome to Buy N Build Real Estate Agent Network!/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create First Property/i })).toBeInTheDocument();
  });

  it('persists draft data in localStorage via AgentService', async () => {
    const app = AgentService.loadApplication();
    app.account.fullLegalName = 'Test Agent Name';
    await AgentService.saveDraft(app);

    const reloaded = AgentService.loadApplication();
    expect(reloaded.account.fullLegalName).toBe('Test Agent Name');
  });
});
