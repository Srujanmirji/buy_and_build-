import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AgentIntroPage } from '../routes/AgentIntroPage';
import { AgentLoginPage } from '../../auth/routes/AgentLoginPage';
import { AgentOnboardingPage } from '../routes/AgentOnboardingPage';
import { AgentSubmittedPage } from '../routes/AgentSubmittedPage';
import { AgentStatusPage } from '../routes/AgentStatusPage';
import { ONBOARDING_STEPS } from '../components/layout/AgentOnboardingLayout';
import { clearSession, getSession, setSession } from '../../../shared/stores/session.store';
import * as otp from '../../../shared/api/otp-auth.api';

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

  it('/agent lists the same steps the application form has', () => {
    render(
      <MemoryRouter initialEntries={['/agent']}>
        <Routes>
          <Route path="/agent" element={<AgentIntroPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const list = screen.getByRole('heading', { name: 'How Onboarding Works' }).nextElementSibling;
    const items = [...(list?.querySelectorAll('li') ?? [])].map((item) => item.textContent ?? '');
    expect(items).toHaveLength(ONBOARDING_STEPS.length);
    ONBOARDING_STEPS.forEach((step, index) => expect(items[index]).toMatch(new RegExp(`^${step.title.replace(/[()&]/g, '\\$&')}`)));
  });

  it('/agent/login is its own agent and promoter portal, not the customer sign-in', () => {
    // The client wants agents, who are paid, kept apart from customers, who are
    // not. Same phone OTP underneath; a different door.
    render(
      <MemoryRouter initialEntries={['/agent/login']}>
        <Routes>
          <Route path="/agent/login" element={<AgentLoginPage />} />
          <Route path="/auth" element={<div>CUSTOMER SIGN IN</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /agent \/ promoter login/i })).toBeInTheDocument();
    expect(screen.queryByText('CUSTOMER SIGN IN')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /customer login/i })).toHaveAttribute('href', '/auth');
  });

  it.each([
    ['/agent/login', '/agent/dashboard'],
    ['/agent/login?redirect=%2Fagent%2Fearnings', '/agent/earnings'],
    ['/agent/login?redirect=%2F%5Cevil.com', '/agent/dashboard'],
  ])('signing in at %s stores the agent session and lands on %s', async (entry, landing) => {
    vi.spyOn(otp, 'checkOtpAllowance').mockResolvedValue({ allowed: true } as never);
    vi.spyOn(otp, 'sendPhoneOtp').mockResolvedValue(undefined as never);
    vi.spyOn(otp, 'verifyPhoneOtp').mockResolvedValue({
      user: { id: 'u1', phone: '+919876543210', fullName: 'Asha Rao', role: 'agent', buyerRole: null, isOnboarded: true },
      onboardingRequired: false,
      token: null,
    } as never);

    const { container } = render(
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/agent/login" element={<AgentLoginPage />} />
          <Route path="/agent/dashboard" element={<div>LANDED /agent/dashboard</div>} />
          <Route path="/agent/earnings" element={<div>LANDED /agent/earnings</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(container.querySelector('#phoneInput') as HTMLInputElement, {
      target: { value: '9876543210' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send verification code/i }));
    const boxes = await waitFor(() => {
      const found = container.querySelectorAll('input[inputmode="numeric"]');
      if (found.length < 6) throw new Error('otp inputs not rendered yet');
      return found;
    });
    '123456'.split('').forEach((digit, i) => {
      const box = boxes[i + (boxes.length > 6 ? 1 : 0)] as HTMLInputElement | undefined;
      if (box) fireEvent.change(box, { target: { value: digit } });
    });

    expect(await screen.findByText(`LANDED ${landing}`, {}, { timeout: 3000 })).toBeInTheDocument();
    expect(getSession()?.user.name).toBe('Asha Rao');
    expect(getSession()?.role).toBe('agent');
    vi.restoreAllMocks();
    clearSession();
  });

  it('an agent already signed in skips the portal and goes to the workspace', () => {
    setSession(
      {
        id: 'u1',
        name: 'Ravi',
        phone: '+919876543210',
        isOnboarded: true,
      },
      'agent',
    );

    render(
      <MemoryRouter initialEntries={['/agent/login']}>
        <Routes>
          <Route path="/agent/login" element={<AgentLoginPage />} />
          <Route path="/agent/dashboard" element={<div>AGENT WORKSPACE</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('AGENT WORKSPACE')).toBeInTheDocument();
    clearSession();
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

  const scan = (kind: string) => ({
    id: `00000000-0000-4000-8000-00000000000${kind === 'pan' ? 2 : 1}`,
    kind,
    contentType: 'application/pdf',
    sizeBytes: 1000,
    originalName: `${kind}.pdf`,
    uploadedAt: '2026-10-20T10:00:00.000Z',
  });

  it.each([
    ['no scans', [], /Upload your PAN card to continue/i],
    ['only an old Aadhaar scan', [scan('aadhaar')], /Upload your PAN card to continue/i],
  ])('will not move past identity with %s on the server', async (_label, documents, message) => {
    signIn();
    respondWith({ '/v1/agent-applications/mine': { referenceNumber: 'BNB-AGENT-2026-100001', status: 'draft', agentType: 'independent_agent', primaryCity: null, submittedAt: null, reviewerFeedback: null }, '/v1/agent-applications/documents': documents });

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

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.queryByTestId('step-review')).not.toBeInTheDocument();
  });

  it('moves past identity with only the PAN scan on the server', async () => {
    signIn();
    respondWith({ '/v1/agent-applications/mine': { referenceNumber: 'BNB-AGENT-2026-100001', status: 'draft', agentType: 'independent_agent', primaryCity: null, submittedAt: null, reviewerFeedback: null }, '/v1/agent-applications/documents': [scan('pan')] });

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
    await screen.findByText(/pan\.pdf/);
    fireEvent.click(screen.getByRole('button', { name: /Review application/i }));

    expect(await screen.findByTestId('step-review')).toBeInTheDocument();
    expect(screen.queryByText(/Aadhaar and PAN scans/i)).not.toBeInTheDocument();
  });

  it('an application sent back for more information comes back with its stored RERA', async () => {
    signIn();
    respondWith({
      '/v1/agent-applications/mine': { referenceNumber: 'BNB-AGENT-2026-100001', status: 'more_info_required', agentType: 'agency_owner', primaryCity: 'Dharwad', submittedAt: '2026-12-01T00:00:00.000Z', reviewerFeedback: 'That RERA number is not yours.', reraNumber: 'PRM/KA/RERA/1251', reraState: 'Karnataka', reraVerifiedAt: null },
      '/v1/agent-applications/documents': [],
    });

    render(
      <MemoryRouter initialEntries={['/agent/onboarding/details']}>
        <Routes>
          <Route path="/agent/onboarding/:stepId" element={<AgentOnboardingPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByLabelText(/RERA registration number/i)).toHaveValue('PRM/KA/RERA/1251');
    expect(screen.getByLabelText(/RERA state/i)).toHaveValue('Karnataka');
  });

  it('asks for the Aadhaar number but never a copy of the card', async () => {
    // A card image breaks PRD.md:63 and the Aadhaar Act; the last four digits
    // of the number are all the application keeps.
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

    expect(await screen.findByLabelText(/Aadhaar number/i)).toBeInTheDocument();
    expect(await screen.findByLabelText(/^PAN card$/i)).toHaveAttribute('type', 'file');
    expect(screen.queryByLabelText(/Aadhaar card/i)).not.toBeInTheDocument();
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
