import { useEffect } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import type { AgentApplicationStatus } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { StatusBadge } from '../components/common/StatusBadge';
import type { ApplicationStatus } from '../types';
import { useMyAgentApplication } from '../use-my-agent-application';
import { useSession } from '../../../shared/stores/session.store';

const CTA = 'inline-flex items-center justify-center min-h-[44px] px-6 rounded-xl text-xs font-black';

/** What each status means for the applicant, and what they can do about it. */
const NEXT: Partial<Record<ApplicationStatus, { title: string; copy: string; action?: { to: string; label: string } }>> = {
  draft: {
    title: 'Not sent yet',
    copy: 'Your application is started but has not been submitted.',
    action: { to: '/agent/onboarding', label: 'Continue your application' },
  },
  submitted: {
    title: 'With our verification team',
    copy: 'We are checking your details against your PAN scan. You will get a notification with the decision.',
  },
  identity_review: {
    title: 'Identity being checked',
    copy: 'Your documents are open with a reviewer. They cannot be changed until the review is done.',
  },
  professional_review: {
    title: 'Final checks',
    copy: 'Your identity is verified. A reviewer is finishing the last checks.',
  },
  more_info_required: {
    title: 'We need a little more',
    copy: 'Read the note from our team below, fix what it asks, and submit again.',
    action: { to: '/agent/onboarding', label: 'Update your application' },
  },
  approved: {
    title: 'You are a Buy N Build agent',
    copy: 'Earn points when someone else posts a property with your code and it passes review.',
    action: { to: '/agent/dashboard', label: 'Open your agent dashboard' },
  },
  rejected: {
    title: 'Not approved',
    copy: 'Read the reason below. You can correct your details and apply again.',
    action: { to: '/agent/onboarding', label: 'Apply again' },
  },
};

function ApplicationSummary({ application }: { application: AgentApplicationStatus }) {
  const status = application.status as ApplicationStatus;
  const next = NEXT[status];

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 pb-6">
        <div className="space-y-1">
          <span className="text-[11px] font-bold uppercase text-slate-600 block font-mono">
            {application.referenceNumber}
          </span>
          <h1 className="font-heading font-black text-2xl text-slate-900">{next?.title ?? 'Under review'}</h1>
        </div>
        <StatusBadge status={next ? status : 'submitted'} />
      </div>

      <p className="text-sm text-slate-700 font-medium leading-relaxed">
        {next?.copy ?? 'Our team is looking at your application.'}
      </p>

      {application.reviewerFeedback && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950">
          <p className="font-black">Note from our team</p>
          <p className="mt-1 font-medium">{application.reviewerFeedback}</p>
        </div>
      )}

      {next?.action && (
        <Link to={next.action.to} className={`${CTA} bg-amber-500 text-brand-ink`}>
          {next.action.label}
        </Link>
      )}
    </>
  );
}

/**
 * Where an agent application stands, as the server has it.
 *
 * This page used to read localStorage and carried a "TEST STATUS VARIANT
 * SIMULATOR" — buttons, shown to every applicant, that set their own status,
 * including to Approved. The seller status screen shipped the same thing once.
 */
export function AgentStatusPage() {
  const session = useSession();
  const location = useLocation();
  const state = useMyAgentApplication(Boolean(session));

  useEffect(() => {
    document.title = 'Application Status — Buy N Build Agent Centre';
  }, []);

  if (!session) {
    return <Navigate to={`/agent/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  }

  return (
    <div className="bg-slate-50 min-h-screen py-12 px-4 sm:px-6 lg:px-8" data-testid="agent-status-page">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/agent" className="flex items-center gap-2 font-heading font-black text-slate-900 text-lg">
            <span>Buy N Build</span>
            <span className="bg-amber-500 text-brand-ink text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
              AGENT CENTRE
            </span>
          </Link>
          <Link to="/properties" className="text-xs font-bold text-slate-600 hover:text-slate-900 min-h-[44px] flex items-center">
            ← Marketplace
          </Link>
        </div>

        <Card className="p-8 bg-white border border-slate-200 rounded-3xl shadow-lg space-y-6">
          {state.phase === 'loading' && (
            <p role="status" className="text-sm font-bold text-slate-600">
              Loading your application…
            </p>
          )}

          {state.phase === 'error' && (
            <div className="space-y-3">
              <h1 className="font-heading font-black text-xl text-slate-900">We could not load your application</h1>
              <p role="alert" className="text-xs text-slate-600 font-medium">{state.message}</p>
              <button type="button" onClick={() => window.location.reload()} className={`${CTA} border border-slate-300 text-slate-800`}>
                Try again
              </button>
            </div>
          )}

          {state.phase === 'ready' && state.application === null && (
            <div className="space-y-3">
              <h1 className="font-heading font-black text-xl text-slate-900">No application yet</h1>
              <p className="text-xs text-slate-600 font-medium">
                Apply to become a Buy N Build agent. It takes a few minutes.
              </p>
              <Link to="/agent/onboarding" className={`${CTA} bg-amber-500 text-brand-ink`}>
                Start your application
              </Link>
            </div>
          )}

          {state.phase === 'ready' && state.application !== null && (
            <ApplicationSummary application={state.application} />
          )}
        </Card>
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default AgentStatusPage;
