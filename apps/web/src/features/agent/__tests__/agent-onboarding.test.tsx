import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AgentIntroPage } from '../routes/AgentIntroPage';
import { AgentLoginPage } from '../../auth/routes/AgentLoginPage';
import { AgentOnboardingPage } from '../routes/AgentOnboardingPage';
import { AgentSubmittedPage } from '../routes/AgentSubmittedPage';
import { AgentStatusPage } from '../routes/AgentStatusPage';
import { AgentService } from '../agent.service';
import { clearSession, getSession, setSession } from '../../../shared/stores/session.store';
import * as otp from '../../auth/otp-auth.api';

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
        email: '',
        role: 'home_builder',
        city: '',
        pincode: '',
        deliverySpeed: 'standard',
        interestedCategories: [],
        whatsappNotifications: false,
        isOnboarded: true,
        createdAt: new Date().toISOString(),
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
