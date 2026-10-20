import { useEffect } from 'react';
import { Link, Navigate } from 'react-router';
import { Badge } from '@buybuild/ui/Badge';
import { useMyAgentApplication } from '../use-my-agent-application';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { useSession } from '../../../shared/stores/session.store';

/** Shown once, straight after submitting. The reference comes from the server. */
export function AgentSubmittedPage() {
  const session = useSession();
  const state = useMyAgentApplication(Boolean(session));

  useEffect(() => {
    document.title = 'Application Submitted — Buy N Build Agent Centre';
  }, []);

  if (!session) return <Navigate to="/agent/login?redirect=%2Fagent%2Fapplication-status" replace />;

  const reference = state.phase === 'ready' ? state.application?.referenceNumber : undefined;

  return (
    <div className="bg-slate-50 min-h-screen py-16 px-4 sm:px-6 lg:px-8 flex justify-center" data-testid="agent-submitted-page">
      <div className="max-w-xl w-full bg-white rounded-3xl border border-slate-200 p-8 sm:p-10 shadow-xl space-y-6 text-center">
        <div className="w-20 h-20 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
          <MarketplaceIcon name="check" className="h-10 w-10" />
        </div>

        <div className="space-y-2">
          <Badge variant="primary" className="bg-emerald-800 text-white font-black">
            APPLICATION SUBMITTED
          </Badge>
          <h1 className="font-heading font-black text-2xl sm:text-3xl text-slate-900">
            We have your application
          </h1>
          <p className="text-sm text-slate-600 font-medium">
            Our verification team will check your details against your Aadhaar and PAN scans. You
            will get a notification in your account with the decision.
          </p>
        </div>

        {reference && (
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <span className="text-[11px] font-bold uppercase text-slate-600 block">Reference number</span>
            <span className="text-base font-black text-slate-900 font-mono">{reference}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to="/agent/application-status"
            className="inline-flex items-center justify-center min-h-[44px] w-full sm:w-auto bg-amber-500 hover:bg-amber-600 text-brand-ink font-black px-6 rounded-xl text-xs"
          >
            View application status →
          </Link>
          <Link
            to="/properties"
            className="inline-flex items-center justify-center min-h-[44px] w-full sm:w-auto border border-slate-300 text-slate-800 font-bold px-6 rounded-xl text-xs"
          >
            Back to marketplace
          </Link>
        </div>
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default AgentSubmittedPage;
