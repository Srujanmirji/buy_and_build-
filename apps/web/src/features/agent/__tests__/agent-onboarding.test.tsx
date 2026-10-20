import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AgentIntroPage } from '../routes/AgentIntroPage';
import { AgentLoginPage } from '../routes/AgentLoginPage';
import { AgentOnboardingPage } from '../routes/AgentOnboardingPage';
import { AgentSubmittedPage } from '../routes/AgentSubmittedPage';
import { AgentStatusPage } from '../routes/AgentStatusPage';
import { clearSession, setSession } from '../../../shared/stores/session.store';

function signIn() {
  setSession({ id: 'user-1', name: 'Asha Rao', isOnboarded: true } as never, 'buyer');
}

/** Answers each path with its JSON; anything else is a 404. */
function respondWith(routes: Record<string, unknown>) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const path = new URL(String(input), 'http://localhost').pathname;
    if (path in routes) return new Response(JSON.stringify(routes[path]), { status: 200 });
    return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
  });
}

describe('Real Estate Agent Onboarding Journey', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearSession();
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

  it('starts empty: no invented applicant, and Aadhaar and PAN can actually be typed', async () => {
    signIn();
    respondWith({ '/v1/agent-applications/mine': { referenceNumber: 'BNB-AGENT-2026-100001', status: 'draft', agentType: 'independent_agent', primaryCity: null, submittedAt: null, reviewerFeedback: null }, '/v1/agent-applications/documents': [] });

    render(
      <MemoryRouter initialEntries={['/agent/onboarding/details']}>
        <Routes>
          <Route path="/agent/onboarding/:stepId" element={<AgentOnboardingPage />} />
        </Routes>
      </MemoryRouter>,
    );

    // The account's own name, not the fixture's "Rajesh Kumar Sharma".
    const name = (await screen.findByLabelText(/Full name/i)) as HTMLInputElement;
    expect(name.value).toBe('Asha Rao');
    expect(screen.queryByText(/Rajesh/i)).not.toBeInTheDocument();
    expect((screen.getByLabelText(/City you work in/i) as HTMLInputElement).value).toBe('');

    fireEvent.change(screen.getByLabelText(/City you work in/i), { target: { value: 'Dharwad' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue to identity/i }));

    const aadhaar = (await screen.findByLabelText(/Aadhaar number/i)) as HTMLInputElement;
    expect(aadhaar.readOnly).toBe(false);
    expect(aadhaar.value).toBe('');
    fireEvent.change(aadhaar, { target: { value: '234567890123' } });
    expect(aadhaar.value).toBe('2345 6789 0123');
  });

  it('will not move past identity until both scans are on the server', async () => {
    signIn();
    respondWith({ '/v1/agent-applications/mine': { referenceNumber: 'BNB-AGENT-2026-100001', status: 'draft', agentType: 'independent_agent', primaryCity: null, submittedAt: null, reviewerFeedback: null }, '/v1/agent-applications/documents': [] });

    render(
      <MemoryRouter initialEntries={['/agent/onboarding/details']}>
        <Routes>
          <Route path="/agent/onboarding/:stepId" element={<AgentOnboardingPage />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(await screen.findByLabelText(/City you work in/i), { target: { value: 'Dharwad' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue to identity/i }));
    fireEvent.change(await screen.findByLabelText(/Aadhaar number/i), { target: { value: '234567890123' } });
    fireEvent.change(screen.getByLabelText(/^PAN$/i), { target: { value: 'ABCDE1234F' } });
    fireEvent.click(screen.getByRole('button', { name: /Review application/i }));

    expect(await screen.findByText(/Upload your Aadhaar card and PAN card/i)).toBeInTheDocument();
    expect(screen.queryByTestId('step-review')).not.toBeInTheDocument();
  });

  it('a submitted applicant is sent to the status page, not back into the form', async () => {
    signIn();
    respondWith({ '/v1/agent-applications/mine': { referenceNumber: 'BNB-AGENT-2026-100001', status: 'submitted', agentType: 'independent_agent', primaryCity: 'Dharwad', submittedAt: '2026-10-20T10:00:00.000Z', reviewerFeedback: null } });

    render(
      <MemoryRouter initialEntries={['/agent/onboarding/agent-type']}>
        <Routes>
          <Route path="/agent/onboarding/:stepId" element={<AgentOnboardingPage />} />
          <Route path="/agent/application-status" element={<div>STATUS PAGE</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('STATUS PAGE')).toBeInTheDocument();
  });

  it('renders Step 1 (Agent Type) with the 6 agent kinds', async () => {
    signIn();
    respondWith({ '/v1/agent-applications/mine': null });

    render(
      <MemoryRouter initialEntries={['/agent/onboarding/agent-type']}>
        <Routes>
          <Route path="/agent/onboarding/:stepId" element={<AgentOnboardingPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: /Select Your Real Estate Agent Profile Type/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Independent Agent')).toBeInTheDocument();
    expect(screen.getByText('Agency Owner / Principal Broker')).toBeInTheDocument();
  });

  it('shows the server reference on the submitted page', async () => {
    signIn();
    respondWith({ '/v1/agent-applications/mine': { referenceNumber: 'BNB-AGENT-2026-100001', status: 'submitted', agentType: 'independent_agent', primaryCity: 'Dharwad', submittedAt: '2026-10-20T10:00:00.000Z', reviewerFeedback: null } });

    render(
      <MemoryRouter initialEntries={['/agent/application-submitted']}>
        <Routes>
          <Route path="/agent/application-submitted" element={<AgentSubmittedPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('BNB-AGENT-2026-100001')).toBeInTheDocument();
    expect(screen.queryByText(/AGT-2026-88412/)).not.toBeInTheDocument();
  });

  it('the status page shows what the server says and has no status simulator', async () => {
    signIn();
    respondWith({ '/v1/agent-applications/mine': { referenceNumber: 'BNB-AGENT-2026-100001', status: 'more_info_required', agentType: 'independent_agent', primaryCity: 'Dharwad', submittedAt: '2026-10-20T10:00:00.000Z', reviewerFeedback: 'The PAN scan is blurred.' } });

    render(
      <MemoryRouter initialEntries={['/agent/application-status']}>
        <Routes>
          <Route path="/agent/application-status" element={<AgentStatusPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('The PAN scan is blurred.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Update your application/i })).toBeInTheDocument();
    expect(screen.queryByText(/SIMULATOR/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approved' })).not.toBeInTheDocument();
  });
});
